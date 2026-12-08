/**
 * Posting rules: how business events become journal entries.
 *
 * Every rule returns a JournalEntryInput; the caller posts it with
 * postJournalEntry() inside the same transaction as the business record.
 * Add a new function here for each automated event (monthly billing,
 * transfer fee, contractor bill, possession / revenue recognition…).
 */
import type { PaymentMethod, PaymentType } from '../../generated/prisma/client.js';
import type { JournalEntryInput } from '../journal/journal.service.js';

/** Account codes used by automatic posting. Must exist in the chart of accounts (see db/chartOfAccounts.ts). */
export const SYSTEM_ACCOUNTS = {
    CASH: '1110',
    BANK: '1121',
    PLOT_RECEIVABLES: '1210',
    MEMBER_DUES: '1220',
    CHEQUES_IN_HAND: '1230',
    PLOT_INVENTORY: '1330',
    CUSTOMER_ADVANCES: '2110',
    CONTRACTOR_PAYABLES: '2210',
    PLOT_SALES: '4100',
    TRANSFER_FEES: '4200',
    MAINTENANCE_CHARGES: '4300',
    LATE_SURCHARGE: '4400',
    OTHER_INCOME: '4900',
    COST_OF_PLOTS_SOLD: '5100',
} as const;

/** Where the money went. */
const DEBIT_ACCOUNT_BY_METHOD: Record<PaymentMethod, string> = {
    cash: SYSTEM_ACCOUNTS.CASH,
    bank_transfer: SYSTEM_ACCOUNTS.BANK,
    online: SYSTEM_ACCOUNTS.BANK,
    cheque: SYSTEM_ACCOUNTS.CHEQUES_IN_HAND, // moved to Bank when the cheque clears
};

/**
 * What the money was for.
 *
 * Plot money (booking, installments, full payment) is held as Customer
 * Advances, a liability, until revenue is recognised (e.g. at possession).
 * That's the common practice for Pakistani housing schemes, but it is a
 * policy decision: confirm it with your accountant. If revenue should be
 * recognised at allotment instead, post Dr 1210 / Cr 4100 at allotment and
 * change these to PLOT_RECEIVABLES.
 */
const CREDIT_ACCOUNT_BY_TYPE: Record<PaymentType, string> = {
    booking: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES,
    installment: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES,
    full_payment: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES,
    penalty: SYSTEM_ACCOUNTS.LATE_SURCHARGE,
    transfer_fee: SYSTEM_ACCOUNTS.TRANSFER_FEES,
    // Dues were already counted as income when billed; paying them clears the receivable.
    maintenance: SYSTEM_ACCOUNTS.MEMBER_DUES,
    other: SYSTEM_ACCOUNTS.OTHER_INCOME,
};

/**
 * On a transfer, the money the seller already paid for the plot now counts
 * for the buyer. Moves that Customer Advances balance from seller to buyer, so
 * each customer's statement stays correct.
 */
export function transferAdvancesEntry(t: {
    transferId: string;
    date: Date;
    amount: string;
    propertyId: string;
    projectId: string | null;
    fromPersonId: string;
    toPersonId: string;
    plotLabel: string;
}): JournalEntryInput {
    const base = { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES, propertyId: t.propertyId, projectId: t.projectId };
    return {
        date: t.date,
        description: `Transfer of plot ${t.plotLabel}: paid balance moved to new owner`,
        sourceType: 'TRANSFER',
        sourceId: t.transferId,
        lines: [
            { ...base, debit: t.amount, personId: t.fromPersonId, memo: 'From seller' },
            { ...base, credit: t.amount, personId: t.toPersonId, memo: 'To buyer' },
        ],
    };
}

export function paymentReceivedEntry(payment: {
    id: string;
    date: Date;
    amount: string;
    type: PaymentType;
    method: PaymentMethod;
    receiptNo: string;
    description: string;
    propertyId: string;
    personId: string | null;
    projectId: string | null;
}): JournalEntryInput {
    const dims = { propertyId: payment.propertyId, personId: payment.personId, projectId: payment.projectId };
    return {
        date: payment.date,
        description: payment.description,
        reference: payment.receiptNo,
        sourceType: 'PAYMENT',
        sourceId: payment.id,
        lines: [
            { accountCode: DEBIT_ACCOUNT_BY_METHOD[payment.method], debit: payment.amount, ...dims },
            { accountCode: CREDIT_ACCOUNT_BY_TYPE[payment.type], credit: payment.amount, ...dims },
        ],
    };
}

/** A cheque we were holding cleared: it moves from Cheques in Hand to the bank. */
export function chequeClearedEntry(c: {
    paymentId: string;
    date: Date;
    amount: string;
    receiptNo: string;
    propertyId: string;
    personId: string | null;
    projectId: string | null;
}): JournalEntryInput {
    const dims = { propertyId: c.propertyId, personId: c.personId, projectId: c.projectId };
    return {
        date: c.date,
        description: `Cheque cleared: receipt ${c.receiptNo}`,
        reference: c.receiptNo,
        sourceType: 'PAYMENT',
        sourceId: c.paymentId,
        lines: [
            { accountCode: SYSTEM_ACCOUNTS.BANK, debit: c.amount, ...dims },
            { accountCode: SYSTEM_ACCOUNTS.CHEQUES_IN_HAND, credit: c.amount, ...dims },
        ],
    };
}

/** Where money paid out comes from (refunds, bills). A cheque we issue is drawn on the bank. */
export const PAYOUT_ACCOUNT_BY_METHOD: Record<PaymentMethod, string> = {
    cash: SYSTEM_ACCOUNTS.CASH,
    bank_transfer: SYSTEM_ACCOUNTS.BANK,
    online: SYSTEM_ACCOUNTS.BANK,
    cheque: SYSTEM_ACCOUNTS.BANK,
};

/**
 * Cancelling a sale clears the owner's paid balance (Customer Advances):
 * the refund goes out of cash / bank, and the deduction the society keeps is
 * income. Deductions post to Other Income; give them their own revenue
 * account if your accountant wants them shown separately.
 */
export function cancellationEntry(c: {
    cancellationId: string;
    date: Date;
    paidAmount: string;
    refundAmount: string;
    deduction: string;
    refundMethod: PaymentMethod | null;
    refundReference: string | null;
    propertyId: string;
    projectId: string | null;
    personId: string;
    plotLabel: string;
}): JournalEntryInput {
    const dims = { propertyId: c.propertyId, personId: c.personId, projectId: c.projectId };
    const lines: JournalEntryInput['lines'] = [
        { accountCode: SYSTEM_ACCOUNTS.CUSTOMER_ADVANCES, debit: c.paidAmount, memo: 'Paid balance cleared', ...dims },
    ];
    if (Number(c.refundAmount) > 0) {
        if (!c.refundMethod) throw new Error('cancellationEntry: refund without a method');
        lines.push({ accountCode: PAYOUT_ACCOUNT_BY_METHOD[c.refundMethod], credit: c.refundAmount, memo: 'Refund to customer', ...dims });
    }
    if (Number(c.deduction) > 0) {
        lines.push({ accountCode: SYSTEM_ACCOUNTS.OTHER_INCOME, credit: c.deduction, memo: 'Cancellation deduction', ...dims });
    }
    return {
        date: c.date,
        description: `Cancellation of plot ${c.plotLabel}`,
        reference: c.refundReference,
        sourceType: 'CANCELLATION',
        sourceId: c.cancellationId,
        lines,
    };
}

/**
 * A bill or expense: Dr the expense / capital-work account. Paid now, the
 * credit is cash or bank; on credit, it's what we owe the vendor.
 */
export function billEntry(b: {
    billId: string;
    date: Date;
    amount: string;
    accountId: string;
    projectId: string | null;
    description: string;
    billNo: string | null;
    paidNowBy: PaymentMethod | null;
    /** The supplier: tagged on the cost line for their party ledger. */
    vendorId?: string | null;
}): JournalEntryInput {
    return {
        date: b.date,
        description: b.description,
        reference: b.billNo,
        sourceType: 'EXPENSE',
        sourceId: b.billId,
        lines: [
            { accountId: b.accountId, debit: b.amount, projectId: b.projectId, vendorId: b.vendorId ?? null },
            {
                accountCode: b.paidNowBy ? PAYOUT_ACCOUNT_BY_METHOD[b.paidNowBy] : SYSTEM_ACCOUNTS.CONTRACTOR_PAYABLES,
                credit: b.amount,
                projectId: b.projectId,
                memo: b.paidNowBy ? 'Paid' : 'Payable to vendor',
            },
        ],
    };
}

/** Paying a bill that was recorded on credit. */
export function billPaymentEntry(p: {
    paymentId: string;
    date: Date;
    amount: string;
    method: PaymentMethod;
    reference: string | null;
    projectId: string | null;
    description: string;
}): JournalEntryInput {
    return {
        date: p.date,
        description: p.description,
        reference: p.reference,
        sourceType: 'EXPENSE',
        sourceId: p.paymentId,
        lines: [
            { accountCode: SYSTEM_ACCOUNTS.CONTRACTOR_PAYABLES, debit: p.amount, projectId: p.projectId },
            { accountCode: PAYOUT_ACCOUNT_BY_METHOD[p.method], credit: p.amount, projectId: p.projectId },
        ],
    };
}

/** A month's dues for every owned plot: each owner owes their share; the total is income. */
export function duesRunEntry(r: {
    runId: string;
    date: Date;
    period: string;
    charges: { propertyId: string; personId: string; projectId: string | null; amount: string; plotLabel: string }[];
    total: string;
}): JournalEntryInput {
    return {
        date: r.date,
        description: `Monthly dues for ${r.period}`,
        reference: r.period,
        sourceType: 'BILLING',
        sourceId: r.runId,
        lines: [
            ...r.charges.map((c) => ({
                accountCode: SYSTEM_ACCOUNTS.MEMBER_DUES,
                debit: c.amount,
                propertyId: c.propertyId,
                personId: c.personId,
                projectId: c.projectId,
                memo: `Plot ${c.plotLabel}`,
            })),
            { accountCode: SYSTEM_ACCOUNTS.MAINTENANCE_CHARGES, credit: r.total, memo: `${r.charges.length} plots` },
        ],
    };
}
