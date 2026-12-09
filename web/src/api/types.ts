/**
 * Shapes the API returns (see server/src/modules). Money is a string such as
 * "125000.5" so no precision is lost; dates are ISO strings. The adapters in
 * ./mappers.ts turn these into the app's view types in ../types/types.ts.
 */
import type { Person } from '../types/types';
import type { PaymentMethod, PaymentStatus, PaymentType } from '../constants/payment';
import type { PropertyStatus } from '../constants/property';
import type { InstallmentType } from '../utils/installments';
import type { Relation } from '../constants/contact';

export type Money = string;

export interface Page<T> {
    total: number;
    page: number;
    pageSize: number;
    items: T[];
}

export interface ApiPerson extends Omit<Person, 'id' | 'email' | 'customOccupation' | 'status'> {
    id: string;
    email: string | null;
    customOccupation: string | null;
    status: 'active' | 'inactive';
    createdAt: string;
    updatedAt: string;
}

export interface PlotRef {
    id: string;
    number: string;
    block: string;
}

export interface ApiCustomerListItem extends ApiPerson {
    propertiesOwned: PlotRef[];
    nomineeOn: PlotRef[];
    /** Details still holding import placeholders, e.g. ["CNIC", "phone"]. */
    missing: string[];
}

export interface ApiPropertyBase {
    id: string;
    number: string;
    block: string;
    street: string;
    size: string;
    widthFt: Money;
    lengthFt: Money;
    isParkFace: boolean;
    isCorner: boolean;
    isFortyFeet: boolean;
    status: PropertyStatus;
    projectId: string | null;
}

export interface ApiPropertyListItem extends ApiPropertyBase {
    owner: Pick<ApiPerson, 'id' | 'name' | 'cnic' | 'phone'> | null;
    financials: { totalAmount: Money } | null;
}

export interface ApiFinancials {
    ratePerMarla: Money;
    totalAmount: Money;
    downPayment: Money;
    parkFaceCharges: Money;
    cornerCharges: Money;
    bookingDate: string | null;
    possessionDate: string | null;
    /** Lump-sum price: the rate is only total ÷ size. */
    priceIsAgreed: boolean;
}

export interface ApiInstallmentPlan {
    id: string;
    installmentType: InstallmentType;
    planYears: number;
    planStartDate: string;
    totalInstallments: number;
    installmentAmount: Money;
}

export interface ApiPayment {
    id: string;
    propertyId: string;
    personId: string | null;
    date: string;
    description: string;
    receiptNo: string;
    amount: Money;
    type: PaymentType | 'transfer_fee';
    status: PaymentStatus;
    method: PaymentMethod;
    notes: string | null;
    journalEntryId: string | null;
    /** Set when the sale this payment belonged to was cancelled. */
    cancellationId: string | null;
    voidedAt: string | null;
    voidReason: string | null;
    voidedBy: string | null;
    bounced: boolean;
    chequeClearedAt: string | null;
    createdAt: string;
}

export interface ScheduleRow {
    number: number;
    dueDate: string;
    amount: Money;
    paid: Money;
    balance: Money;
    status: 'paid' | 'partial' | 'due' | 'overdue' | 'upcoming';
}

export interface ApiSummary {
    totalAmount: Money | null;
    totalPaid: Money;
    pendingAmount: Money | null;
    paidInstallments?: number;
    pendingInstallments?: number;
    overdueInstallments?: number;
    nextDue: { number: number; date: string; amount: Money } | null;
    schedule?: ScheduleRow[];
}

export interface ApiNote {
    id: string;
    propertyId: string;
    content: string;
    createdBy: string;
    createdAt: string;
}

export interface ApiDocument {
    id: string;
    propertyId: string;
    name: string;
    type: string;
    url: string;
    mimeType: string | null;
    size: number | null;
    uploadedBy: string | null;
    sharedWithOwner: boolean;
    uploadedAt: string;
}

export interface ApiTransfer {
    id: string;
    transferDate: string;
    fee: Money;
    notes: string | null;
    fromPerson: { id: string; name: string };
    toPerson: { id: string; name: string };
}

export interface ApiCancellation {
    id: string;
    cancelledAt: string;
    reason: string;
    totalAmount: Money | null;
    paidAmount: Money;
    deduction: Money;
    refundAmount: Money;
    refundMethod: PaymentMethod | null;
    refundReference: string | null;
    person: { id: string; name: string };
}

/** GET /properties/:id/cancellation/preview */
export interface CancellationPreview {
    owner: { id: string; name: string };
    registeredAt: string;
    totalAmount: Money | null;
    paidAmount: Money;
    pendingPayments: number;
}

/** GET /payments/:id/receipt (and /me/payments/:id/receipt for customers) */
export interface ApiReceipt {
    company: { name: string; phone: string | null; email: string | null; address: string | null } | null;
    payment: ApiPayment & {
        person: (Pick<ApiPerson, 'id' | 'title' | 'name' | 'cnic' | 'fatherHusband' | 'fatherHusbandName' | 'phone' | 'address'>) | null;
    };
    property: { id: string; number: string; block: string; street: string; size: string };
    account: { totalAmount: Money | null; totalPaid: Money; pendingAmount: Money | null };
    recordedBy: string | null;
    voucherNo: string | null;
    /** Last time it was corrected (edit with history), for "Revised" on a reprint. */
    revisedAt?: string | null;
}

export interface ApiPropertyDetail extends ApiPropertyBase {
    project: { id: string; name: string } | null;
    ownership: { id: string; personId: string; registeredAt: string } | null;
    owner: ApiPerson | null;
    nominee: { id: string; relation: Relation; relationName: string; createdAt: string } | null;
    nomineePerson: ApiPerson | null;
    financials: ApiFinancials | null;
    installmentPlan: ApiInstallmentPlan | null;
    payments: ApiPayment[];
    documents?: ApiDocument[];
    notes?: ApiNote[];
    transfers?: ApiTransfer[];
    cancellations?: ApiCancellation[];
    summary: ApiSummary;
}

/** GET /reports/portfolio */
export interface ApiPortfolioItem extends ApiPropertyBase {
    owner: ApiPerson | null;
    financials: ApiFinancials | null;
    installmentPlan: ApiInstallmentPlan | null;
    payments: ApiPayment[];
    summary: ApiSummary;
}

export interface OverviewAccount {
    id: string;
    code: string;
    name: string;
    balance: Money;
}

export interface OverviewHead {
    id: string;
    code: string;
    name: string;
    amount: Money;
}

/** Dashboard numbers. `money` and `books` are null when the user may not see them. */
export interface ApiOverview {
    properties: Record<'total' | PropertyStatus, number>;
    customers: number;
    missingDetails: number;
    duplicateGroups: number;
    newEnquiries: number;
    overdueInstallments: { count: number; plots: number };
    unclearedPayments: { count: number };
    chequesWaiting: { count: number };
    money: {
        receivedToday: { amount: Money; count: number; from: string };
        receivedThisMonth: { amount: Money; count: number; from: string };
        receivedLastMonth: { amount: Money; count: number };
        /** Six calendar months, oldest first; month is "YYYY-MM". */
        collections: { month: string; amount: Money; count: number }[];
        unclearedPayments: Money;
        chequesWaiting: Money;
        owedOnSales: { amount: Money; plots: number };
        overdueInstallments: Money;
    } | null;
    books: {
        cash: OverviewAccount | null;
        banks: OverviewAccount[];
        chequesInHand: OverviewAccount | null;
        unclassified: OverviewAccount | null;
        spentThisMonth: { expenses: Money; development: Money };
        topHeads: OverviewHead[];
        topHeadsThisMonth: OverviewHead[];
    } | null;
}

/* ------------------------------ request bodies ----------------------------- */

export type PersonInput = Omit<Person, 'id'>;

export type PersonRef = { personId: string } | { person: PersonInput };

export interface NomineeInput {
    nominee: PersonRef;
    relation: Relation;
    relationName: string;
}

export interface SaleTerms {
    ratePerMarla: number;
    cornerCharges: number;
    parkFaceCharges: number;
    downPayment: number;
    installmentType: InstallmentType;
    planYears: number;
    planStartDate: string;
    possessionDate?: string | null;
    /** A lump-sum price agreed with the buyer; replaces rate × size when set. */
    agreedTotal?: number | null;
}

export interface ReceiptInput {
    receiptNo: string;
    method: PaymentMethod;
    date?: string;
}

export interface TransferInput {
    buyer: PersonRef;
    nominee?: NomineeInput;
    transferDate: string;
    fee: number;
    feeReceipt?: ReceiptInput;
    notes?: string;
}

export interface CancelInput {
    cancelDate: string;
    reason: string;
    deduction: number;
    refund?: { method: PaymentMethod; reference?: string };
}

export interface BookingInput {
    buyer: PersonRef;
    nominee?: NomineeInput;
    bookingDate: string;
    terms: SaleTerms;
    downPaymentReceipt?: ReceiptInput;
}
