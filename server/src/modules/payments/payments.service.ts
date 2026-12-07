import type { PaymentMethod, PaymentStatus, PaymentType } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { Decimal } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { formatEntryNo, postJournalEntry, reverseJournalEntry } from '../journal/journal.service.js';
import { SYSTEM_ACCOUNTS, chequeClearedEntry, paymentReceivedEntry } from '../posting/postingRules.js';
import { summarize } from '../properties/properties.service.js';
import { sendMail } from '../../lib/mailer.js';
import { formatDate } from '../../lib/dates.js';
import { renderSlip, slipFileName } from './slip.js';
import { logoForPdf } from '../website/branding.js';

export interface RecordPaymentInput {
    propertyId: string;
    /** Who paid. Defaults to the plot's current owner. */
    personId?: string | null;
    date: Date;
    description: string;
    receiptNo: string;
    amount: string;
    type: PaymentType;
    status: PaymentStatus;
    method: PaymentMethod;
    notes?: string;
    recordedById: string;
}

/**
 * Saves a payment and, if it is `paid`, posts it to the ledger in the same
 * transaction. Marks the plot `sold` once its full price has been paid.
 */
export async function recordPayment(tx: Tx, input: RecordPaymentInput) {
    if (new Decimal(input.amount).lte(0)) throw unprocessable('Amount must be greater than zero');

    const property = await tx.property.findUnique({
        where: { id: input.propertyId },
        include: { ownerships: { where: { endedAt: null }, orderBy: { registeredAt: 'desc' }, take: 1 } },
    });
    if (!property) throw notFound('Property');

    const personId = input.personId === undefined ? (property.ownerships[0]?.personId ?? null) : input.personId;
    const { propertyId, recordedById, ...rest } = input;
    const payment = await tx.payment.create({ data: { ...rest, propertyId, personId, recordedById } });

    if (payment.status !== 'paid') return payment;
    return postPayment(tx, payment.id, property.projectId, recordedById);
}

/** Posts a saved payment to the ledger (used when recording a paid payment, or confirming a pending one). */
async function postPayment(tx: Tx, paymentId: string, projectId: string | null, userId: string) {
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const entry = await postJournalEntry(tx, {
        ...paymentReceivedEntry({ ...payment, amount: payment.amount.toFixed(2), projectId }),
        createdBy: userId,
    });
    const updated = await tx.payment.update({ where: { id: payment.id }, data: { journalEntryId: entry.id } });
    await markSoldIfFullyPaid(tx, payment.propertyId);
    return updated;
}

/** A pending payment (e.g. post-dated cheque) is received: mark it paid and post it. */
export async function confirmPayment(paymentId: string, opts: { date?: Date; method?: PaymentMethod; userId: string }) {
    return prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { property: { select: { projectId: true } } } });
        if (!payment) throw notFound('Payment');
        if (payment.status === 'paid') throw conflict('This payment is already marked as paid');
        if (payment.status === 'void') throw conflict('This payment is void');
        if (payment.cancellationId) throw conflict('This payment belongs to a cancelled sale and can no longer be confirmed');
        await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'paid', date: opts.date ?? payment.date, method: opts.method ?? payment.method },
        });
        return postPayment(tx, payment.id, payment.property.projectId, opts.userId);
    });
}

/** Today in Pakistan, as a date-only value. */
const today = () => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())}T00:00:00.000Z`);

/**
 * A cheque received earlier (posted to Cheques in Hand) was deposited and
 * cleared: moves it to the bank.
 */
export async function clearCheque(paymentId: string, opts: { date?: Date; userId: string }) {
    return prisma.$transaction(async (tx) => {
        const payment = await tx.payment.findUnique({
            where: { id: paymentId },
            include: { property: { select: { projectId: true } }, journalEntry: { include: { lines: { include: { account: { select: { code: true } } } } } } },
        });
        if (!payment) throw notFound('Payment');
        if (payment.status !== 'paid' || !payment.journalEntry) throw conflict('Only a received (paid) cheque can be cleared');
        if (payment.method !== 'cheque') throw conflict('This payment was not made by cheque');
        if (payment.chequeClearedAt) throw conflict('This cheque has already been cleared');
        const inHand = payment.journalEntry.lines.some((l) => l.account.code === SYSTEM_ACCOUNTS.CHEQUES_IN_HAND && l.debit.gt(0));
        if (!inHand) throw conflict('This payment was posted straight to the bank, so there is nothing to clear');
        const date = opts.date ?? today();
        if (date < payment.date) throw unprocessable('The clearing date cannot be before the payment date');

        const entry = await postJournalEntry(tx, {
            ...chequeClearedEntry({
                paymentId: payment.id, date, amount: payment.amount.toFixed(2), receiptNo: payment.receiptNo,
                propertyId: payment.propertyId, personId: payment.personId, projectId: payment.property.projectId,
            }),
            createdBy: opts.userId,
        });
        return tx.payment.update({ where: { id: payment.id }, data: { chequeClearedAt: date, chequeClearEntryId: entry.id } });
    });
}

/**
 * Voids a payment entered by mistake, or a cheque the bank returned
 * (`bounced`). Its ledger entries (and the cheque clearing, if any) are
 * reversed, so the money no longer counts; the payment stays on file,
 * marked void, for the record.
 */
export async function voidPayment(paymentId: string, opts: { reason: string; date?: Date; bounced?: boolean; userId: string; userName: string }) {
    return prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "payments" WHERE "id" = ${paymentId} FOR UPDATE`;
        const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { transfer: { select: { id: true } } } });
        if (!payment) throw notFound('Payment');
        if (payment.status === 'void') throw conflict('This payment is already void');
        if (payment.cancellationId) throw conflict('This payment belongs to a cancelled sale; its money was settled in the cancellation');
        if (payment.transfer) throw conflict('This is the fee of a plot transfer and cannot be voided on its own');
        if (opts.bounced && payment.method !== 'cheque') throw unprocessable('Only a cheque can bounce; void it instead');
        const date = opts.date ?? today();
        const reason = opts.bounced ? `Cheque bounced: ${opts.reason}` : opts.reason;

        for (const entryId of [payment.chequeClearEntryId, payment.journalEntryId]) {
            if (!entryId) continue;
            const entry = await tx.journalEntry.findUniqueOrThrow({ where: { id: entryId } });
            if (entry.status === 'REVERSED') continue; // already undone by hand from Vouchers
            if (date < entry.date) throw unprocessable(`The void date cannot be before ${formatEntryNo(entry.entryNo)} (${formatDate(entry.date)})`);
            await reverseJournalEntry(tx, entryId, { date, reason: `Payment ${payment.receiptNo} void (${reason})`, createdBy: opts.userId, allowAutomatic: true });
        }

        const updated = await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'void', voidedAt: new Date(), voidReason: reason, voidedBy: opts.userName, bounced: !!opts.bounced },
        });
        await reopenIfNotFullyPaid(tx, payment.propertyId);
        return updated;
    });
}

async function reopenIfNotFullyPaid(tx: Tx, propertyId: string) {
    const p = await tx.property.findUniqueOrThrow({
        where: { id: propertyId },
        include: { financials: true, installmentPlan: true, payments: true },
    });
    if (p.status !== 'sold' || !p.financials) return;
    const { pendingAmount } = summarize(p);
    if (pendingAmount?.gt(0)) await tx.property.update({ where: { id: propertyId }, data: { status: 'reserved' } });
}

async function markSoldIfFullyPaid(tx: Tx, propertyId: string) {
    const p = await tx.property.findUniqueOrThrow({
        where: { id: propertyId },
        include: { financials: true, installmentPlan: true, payments: true },
    });
    if (p.status === 'sold' || !p.financials) return;
    const { pendingAmount } = summarize(p);
    if (pendingAmount?.isZero()) await tx.property.update({ where: { id: propertyId }, data: { status: 'sold' } });
}

/** Data for printing a payment slip / receipt. */
export async function getReceipt(paymentId: string) {
    const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        include: {
            person: { select: { id: true, title: true, name: true, cnic: true, fatherHusband: true, fatherHusbandName: true, phone: true, address: true, email: true } },
            property: { include: { financials: true, installmentPlan: true, payments: true } },
            recordedBy: { select: { name: true } },
            journalEntry: { select: { entryNo: true } },
        },
    });
    if (!payment) throw notFound('Payment');
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    const { property, recordedBy, journalEntry, ...rest } = payment;
    const summary = summarize(property);

    return {
        company: settings && {
            name: settings.companyName, phone: settings.companyPhone, email: settings.companyEmail, address: settings.companyAddress,
        },
        payment: rest,
        property: { id: property.id, number: property.number, block: property.block, street: property.street, size: property.size },
        account: { totalAmount: summary.totalAmount, totalPaid: summary.totalPaid, pendingAmount: summary.pendingAmount },
        recordedBy: recordedBy?.name ?? null,
        voucherNo: journalEntry ? `JV-${String(journalEntry.entryNo).padStart(6, '0')}` : null,
    };
}

/** The slip as a PDF, for staff (everything) or the customer (no internal fields). */
export async function slipPdf(paymentId: string, forCustomer: boolean) {
    const receipt = await getReceipt(paymentId);
    const pdf = await renderSlip(receipt, { forCustomer, companyFallback: 'Housing Society', logo: await logoForPdf() });
    return { receipt, pdf, fileName: slipFileName(receipt) };
}

/**
 * Emails the slip to the customer (their email on file unless `to` is given)
 * and notes it on the plot, so staff can see who was sent what.
 */
export async function emailSlip(paymentId: string, to: string | undefined, sentBy: string) {
    const { receipt, pdf, fileName } = await slipPdf(paymentId, true);
    const recipient = to ?? receipt.payment.person?.email ?? undefined;
    if (!recipient) throw unprocessable('This customer has no email address on file. Enter one to send the slip to.');

    const company = receipt.company?.name || 'Housing Society';
    const name = receipt.payment.person ? `${receipt.payment.person.title} ${receipt.payment.person.name}` : 'Sir / Madam';
    const plot = `${receipt.property.block ? `${receipt.property.block}-` : ''}${receipt.property.number}`;
    const amount = `Rs ${Number(receipt.payment.amount).toLocaleString('en-US')}`;
    const date = formatDate(receipt.payment.date);
    const contact = [receipt.company?.phone, receipt.company?.email].filter(Boolean).join(' · ');
    const text = [
        `Dear ${name},`,
        '',
        `Thank you for your payment of ${amount} for Plot ${plot} on ${date}.`,
        `Your payment slip (receipt no. ${receipt.payment.receiptNo}) is attached.`,
        '',
        'Regards,',
        company,
        ...(contact ? [contact] : []),
    ].join('\n');
    const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
    const html = text.split('\n').map((line) => (line ? `<p style="margin:0 0 4px">${esc(line)}</p>` : '<br>')).join('');

    const result = await sendMail({
        to: recipient,
        subject: `Payment slip ${receipt.payment.receiptNo} - ${company}`,
        text,
        html,
        replyTo: receipt.company?.email || undefined,
        attachments: [{ filename: fileName, content: pdf, contentType: 'application/pdf' }],
    });
    await prisma.note.create({
        data: { propertyId: receipt.property.id, content: `Payment slip ${receipt.payment.receiptNo} emailed to ${recipient}.`, createdBy: sentBy },
    });
    return { to: recipient, ...result };
}
