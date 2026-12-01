import type { PaymentMethod, PaymentStatus, PaymentType } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { Decimal } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { postJournalEntry } from '../journal/journal.service.js';
import { paymentReceivedEntry } from '../posting/postingRules.js';
import { summarize } from '../properties/properties.service.js';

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
        if (payment.cancellationId) throw conflict('This payment belongs to a cancelled sale and can no longer be confirmed');
        await tx.payment.update({
            where: { id: payment.id },
            data: { status: 'paid', date: opts.date ?? payment.date, method: opts.method ?? payment.method },
        });
        return postPayment(tx, payment.id, payment.property.projectId, opts.userId);
    });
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
            person: { select: { id: true, title: true, name: true, cnic: true, fatherHusband: true, fatherHusbandName: true, phone: true, address: true } },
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
