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
