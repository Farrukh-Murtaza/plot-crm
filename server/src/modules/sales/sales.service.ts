import type { InstallmentType, PaymentMethod } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { Decimal, ZERO } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { resolvePerson } from '../customers/customers.service.js';
import type { NomineeInput, PersonRefInput } from '../customers/person.schema.js';
import { recordPayment } from '../payments/payments.service.js';
import { postJournalEntry } from '../journal/journal.service.js';
import { SYSTEM_ACCOUNTS, cancellationEntry, transferAdvancesEntry } from '../posting/postingRules.js';
import { computePlan, computePrice } from '../properties/propertyMath.js';
import { getPropertyDetail } from '../properties/properties.service.js';

export interface SaleTermsInput {
    ratePerMarla: string;
    cornerCharges: string; // percent
    parkFaceCharges: string; // percent
    downPayment: string;
    installmentType: InstallmentType;
    planYears: number; // 0 = no installment plan (full payment)
    planStartDate: Date;
    possessionDate?: Date | null;
    /** A lump-sum price agreed with the buyer. When set, it is the total and the rate is shown as total ÷ size. */
    agreedTotal?: string | null;
}

export interface ReceiptInput {
    receiptNo: string;
    method: PaymentMethod;
    date?: Date;
}

const plotLabel = (p: { block: string; number: string }) => (p.block ? `${p.block}-${p.number}` : p.number);

async function lockProperty(tx: Tx, propertyId: string) {
    // Row lock: two people can't book / transfer the same plot at the same moment.
    await tx.$executeRaw`SELECT 1 FROM "properties" WHERE "id" = ${propertyId} FOR UPDATE`;
    const property = await tx.property.findUnique({
        where: { id: propertyId },
        include: { ownerships: { where: { endedAt: null }, orderBy: { registeredAt: 'desc' }, take: 1 } },
    });
    if (!property) throw notFound('Property');
    return property;
}

/** What this person has paid towards this plot, per the ledger (their Customer Advances balance). */
async function paidBalance(tx: Tx, propertyId: string, personId: string) {
    const advances = await tx.account.findUniqueOrThrow({ where: { code: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES } });
    const sums = await tx.journalLine.aggregate({
        where: { accountId: advances.id, propertyId, personId },
        _sum: { debit: true, credit: true },
    });
    return (sums._sum.credit ?? ZERO).minus(sums._sum.debit ?? ZERO);
}

/** Saves price + plan. The total is rate × size (+ premiums), or the agreed lump sum. */
async function saveTerms(tx: Tx, property: { id: string; size: string; isCorner: boolean; isParkFace: boolean }, terms: SaleTermsInput, bookingDate?: Date) {
    const sizeMarla = new Decimal(property.size || 0);
    if (sizeMarla.lte(0)) throw unprocessable('This plot has no size; set its size (marla) before selling it');

    const agreed = terms.agreedTotal ? new Decimal(terms.agreedTotal) : null;
    const { totalAmount } = agreed
        ? { totalAmount: agreed }
        : computePrice({
              sizeMarla,
              ratePerMarla: terms.ratePerMarla,
              isCorner: property.isCorner,
              cornerPercent: terms.cornerCharges,
              isParkFace: property.isParkFace,
              parkFacePercent: terms.parkFaceCharges,
          });
    const downPayment = new Decimal(terms.downPayment);
    if (totalAmount.lte(0)) throw unprocessable('Total price must be greater than zero');
    if (downPayment.gt(totalAmount)) throw unprocessable('Down payment cannot be more than the total price');

    const plan = computePlan({ totalAmount, downPayment, installmentType: terms.installmentType, planYears: terms.planYears });
    if (plan.remaining.gt(0) && plan.totalInstallments === 0) {
        throw unprocessable('Choose an installment plan, or set the down payment to the full price');
    }

    const financials = {
        ratePerMarla: agreed ? agreed.dividedBy(sizeMarla).toDecimalPlaces(2) : terms.ratePerMarla,
        cornerCharges: agreed ? '0' : terms.cornerCharges,
        parkFaceCharges: agreed ? '0' : terms.parkFaceCharges,
        priceIsAgreed: !!agreed,
        totalAmount,
        downPayment,
        possessionDate: terms.possessionDate,
    };
    await tx.propertyFinancials.upsert({
        where: { propertyId: property.id },
        create: { propertyId: property.id, bookingDate, ...financials },
        update: financials,
    });

    if (plan.totalInstallments > 0) {
        const planData = {
            installmentType: terms.installmentType,
            planYears: terms.planYears,
            planStartDate: terms.planStartDate,
            totalInstallments: plan.totalInstallments,
            installmentAmount: plan.installmentAmount,
        };
        await tx.installmentPlan.upsert({
            where: { propertyId: property.id },
            create: { propertyId: property.id, ...planData },
            update: planData,
        });
    } else {
        await tx.installmentPlan.deleteMany({ where: { propertyId: property.id } });
    }
}

async function saveNominee(tx: Tx, propertyId: string, ownerPersonId: string, input: NomineeInput) {
    const nominee = await resolvePerson(tx, input.nominee);
    if (nominee.id === ownerPersonId) throw unprocessable('The nominee cannot be the owner');
    await tx.propertyNominee.deleteMany({ where: { propertyId, ownerPersonId } });
    await tx.propertyNominee.create({
        data: { propertyId, ownerPersonId, nomineePersonId: nominee.id, nomineeRelation: input.relation, nomineeRelationName: input.relationName },
    });
}

/* -------------------------------------------------------------------------- */

/**
 * First sale of a plot by the society: buyer (+ nominee), price, installment
 * plan and, optionally, the down payment received now (posted to the ledger).
 */
export async function bookProperty(
    propertyId: string,
    input: {
        buyer: PersonRefInput;
        nominee?: NomineeInput;
        bookingDate: Date;
        terms: SaleTermsInput;
        downPaymentReceipt?: ReceiptInput;
    },
    userId: string,
) {
    await prisma.$transaction(async (tx) => {
        const property = await lockProperty(tx, propertyId);
        if (property.ownerships.length || !['available', 'pending'].includes(property.status)) {
            throw conflict(`Plot ${plotLabel(property)} is already ${property.status}; use transfer for resale`);
        }

        const buyer = await resolvePerson(tx, input.buyer);
        await tx.propertyOwnership.create({ data: { propertyId, personId: buyer.id, registeredAt: input.bookingDate } });
        if (input.nominee) await saveNominee(tx, propertyId, buyer.id, input.nominee);
        await saveTerms(tx, property, input.terms, input.bookingDate);
        await tx.property.update({ where: { id: propertyId }, data: { status: 'reserved' } });

        const downPayment = new Decimal(input.terms.downPayment);
        if (input.downPaymentReceipt && downPayment.gt(0)) {
            await recordPayment(tx, {
                propertyId,
                personId: buyer.id,
                date: input.downPaymentReceipt.date ?? input.bookingDate,
                description: 'Booking / Down Payment',
                receiptNo: input.downPaymentReceipt.receiptNo,
                amount: downPayment.toFixed(2),
                type: 'booking',
                status: 'paid',
                method: input.downPaymentReceipt.method,
                recordedById: userId,
            });
        }
    });
    return getPropertyDetail(propertyId, { includeInternal: true });
}

/** Edit price / plan of a booked plot (the web form's "edit" mode). */
export async function updateSaleTerms(propertyId: string, terms: SaleTermsInput) {
    await prisma.$transaction(async (tx) => {
        const property = await lockProperty(tx, propertyId);
        if (!property.ownerships.length) throw unprocessable('This plot has not been sold yet');
        await saveTerms(tx, property, terms);
    });
    return getPropertyDetail(propertyId, { includeInternal: true });
}

export async function setNominee(propertyId: string, input: NomineeInput | null) {
    await prisma.$transaction(async (tx) => {
        const property = await lockProperty(tx, propertyId);
        const owner = property.ownerships[0];
        if (!owner) throw unprocessable('This plot has no owner');
        if (input) await saveNominee(tx, propertyId, owner.personId, input);
        else await tx.propertyNominee.deleteMany({ where: { propertyId, ownerPersonId: owner.personId } });
    });
    return getPropertyDetail(propertyId, { includeInternal: true });
}

/**
 * Resale from the current owner to a new buyer. Keeps the price, plan and
 * payment history; moves the paid balance to the buyer in the ledger; and
 * records the transfer fee if one is charged.
 */
export async function transferProperty(
    propertyId: string,
    input: {
        buyer: PersonRefInput;
        nominee?: NomineeInput;
        transferDate: Date;
        fee: string;
        feeReceipt?: ReceiptInput;
        notes?: string;
    },
    userId: string,
) {
    await prisma.$transaction(async (tx) => {
        const property = await lockProperty(tx, propertyId);
        const current = property.ownerships[0];
        if (!current) throw unprocessable('Only a sold/booked plot can be transferred');
        if (input.transferDate < current.registeredAt) throw unprocessable('Transfer date is before the current owner registered');

        const buyer = await resolvePerson(tx, input.buyer);
        if (buyer.id === current.personId) throw unprocessable('The buyer is already the owner');

        await tx.propertyOwnership.update({ where: { id: current.id }, data: { endedAt: input.transferDate } });
        await tx.propertyOwnership.create({ data: { propertyId, personId: buyer.id, registeredAt: input.transferDate } });
        if (input.nominee) await saveNominee(tx, propertyId, buyer.id, input.nominee);

        const fee = new Decimal(input.fee);
        const transfer = await tx.propertyTransfer.create({
            data: {
                propertyId, fromPersonId: current.personId, toPersonId: buyer.id,
                transferDate: input.transferDate, fee, notes: input.notes, createdById: userId,
            },
        });

        // Seller's paid balance on this plot (Customer Advances) → buyer.
        const sellerBalance = await paidBalance(tx, propertyId, current.personId);
        if (sellerBalance.gt(0)) {
            await postJournalEntry(tx, {
                ...transferAdvancesEntry({
                    transferId: transfer.id, date: input.transferDate, amount: sellerBalance.toFixed(2),
                    propertyId, projectId: property.projectId, fromPersonId: current.personId, toPersonId: buyer.id,
                    plotLabel: plotLabel(property),
                }),
                createdBy: userId,
            });
        }

        if (fee.gt(0) && input.feeReceipt) {
            const payment = await recordPayment(tx, {
                propertyId,
                personId: buyer.id,
                date: input.feeReceipt.date ?? input.transferDate,
                description: `Transfer fee: plot ${plotLabel(property)}`,
                receiptNo: input.feeReceipt.receiptNo,
                amount: fee.toFixed(2),
                type: 'transfer_fee',
                status: 'paid',
                method: input.feeReceipt.method,
                recordedById: userId,
            });
            await tx.propertyTransfer.update({ where: { id: transfer.id }, data: { feePaymentId: payment.id } });
        }
    });
    return getPropertyDetail(propertyId, { includeInternal: true });
}

/* -------------------------------------------------------------------------- */

/** Numbers the cancel form shows before anything is saved. */
export async function cancellationPreview(propertyId: string) {
    const property = await prisma.property.findUnique({
        where: { id: propertyId },
        include: {
            ownerships: { where: { endedAt: null }, include: { person: { select: { id: true, name: true } } }, take: 1 },
            financials: true,
        },
    });
    if (!property) throw notFound('Property');
    const current = property.ownerships[0];
    if (!current) throw unprocessable('This plot has no owner, so there is nothing to cancel');
    const pendingPayments = await prisma.payment.count({ where: { propertyId, cancellationId: null, status: { not: 'paid' } } });
    return {
        owner: current.person,
        registeredAt: current.registeredAt,
        totalAmount: property.financials?.totalAmount ?? null,
        paidAmount: await paidBalance(prisma, propertyId, current.personId),
        pendingPayments,
    };
}

export interface CancelInput {
    cancelDate: Date;
    reason: string;
    /** Kept by the society; the rest of the paid balance is refunded. */
    deduction: string;
    refund?: { method: PaymentMethod; reference?: string };
}

/**
 * Cancels the current sale: the owner's paid balance is refunded minus the
 * deduction (posted to the ledger), the sale's payments stop counting
 * towards the plot, the price and plan are cleared, and the plot is
 * available again. Pending cheques of the sale can no longer be confirmed.
 */
export async function cancelSale(propertyId: string, input: CancelInput, userId: string) {
    await prisma.$transaction(async (tx) => {
        const property = await lockProperty(tx, propertyId);
        const current = property.ownerships[0];
        if (!current) throw unprocessable('This plot has no owner, so there is nothing to cancel');
        if (input.cancelDate < current.registeredAt) throw unprocessable('Cancellation date is before the owner registered');

        const paid = Decimal.max(await paidBalance(tx, propertyId, current.personId), 0);
        const deduction = new Decimal(input.deduction);
        if (deduction.gt(paid)) throw unprocessable(`The deduction cannot be more than the amount paid (${paid.toFixed(2)})`);
        const refund = paid.minus(deduction);
        if (refund.gt(0) && !input.refund) throw unprocessable('Choose how the refund is paid');

        const financials = await tx.propertyFinancials.findUnique({ where: { propertyId } });
        const cancellation = await tx.propertyCancellation.create({
            data: {
                propertyId,
                personId: current.personId,
                cancelledAt: input.cancelDate,
                reason: input.reason,
                totalAmount: financials?.totalAmount ?? null,
                paidAmount: paid,
                deduction,
                refundAmount: refund,
                refundMethod: refund.gt(0) ? input.refund!.method : null,
                refundReference: refund.gt(0) ? (input.refund!.reference || null) : null,
                createdById: userId,
            },
        });

        // Every payment of this sale (including earlier owners' before a transfer) stops counting.
        // (Monthly dues payments stay: dues belong to the plot, not to the sale.)
        await tx.payment.updateMany({ where: { propertyId, cancellationId: null, type: { not: 'maintenance' } }, data: { cancellationId: cancellation.id } });

        if (paid.gt(0)) {
            const entry = await postJournalEntry(tx, {
                ...cancellationEntry({
                    cancellationId: cancellation.id,
                    date: input.cancelDate,
                    paidAmount: paid.toFixed(2),
                    refundAmount: refund.toFixed(2),
                    deduction: deduction.toFixed(2),
                    refundMethod: cancellation.refundMethod,
                    refundReference: cancellation.refundReference,
                    propertyId,
                    projectId: property.projectId,
                    personId: current.personId,
                    plotLabel: plotLabel(property),
                }),
                createdBy: userId,
            });
            await tx.propertyCancellation.update({ where: { id: cancellation.id }, data: { journalEntryId: entry.id } });
        }

        await tx.propertyOwnership.update({ where: { id: current.id }, data: { endedAt: input.cancelDate } });
        await tx.propertyNominee.deleteMany({ where: { propertyId } });
        await tx.installmentPlan.deleteMany({ where: { propertyId } });
        await tx.propertyFinancials.deleteMany({ where: { propertyId } });
        await tx.property.update({ where: { id: propertyId }, data: { status: 'available' } });
    });
    return getPropertyDetail(propertyId, { includeInternal: true });
}
