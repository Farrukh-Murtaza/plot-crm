// src/types/types.ts
import { type Title, type Relation, type Occupation, type FatherHusband } from '../constants/contact';
import type { CustomerStatus } from '../constants/customer';
import type { ReportType } from '../constants/report';
import type { PaymentType, PaymentMethod, PaymentStatus } from '../constants/payment';
import type { PropertyStatus } from '../constants/property';
import type { InstallmentType } from '../utils/installments';
import type { ApiCancellation, ApiTransfer, ScheduleRow } from '../api/types';

/* -------------------------------------------------------------------------- */
/*                                  COMMON                                    */
/* -------------------------------------------------------------------------- */

export type Theme = "light" | "dark";

/* -------------------------------------------------------------------------- */
/*                                   PERSON                                   */
/* -------------------------------------------------------------------------- */
/**
 * Master record for a real person.
 *
 * A person can:
 * - own a property
 * - be a nominee
 * - own multiple properties
 * - be a nominee for another property
 *
 * We should never create another Person record just because
 * their role changes.
 */
export interface Person {
    id?: string;
    title: Title;
    name: string;
    cnic: string;
    fatherHusband: FatherHusband,
    fatherHusbandName: string,
    email?: string;
    address: string;
    phone: string;
    whatsapp: string;
    occupation: Occupation;
    customOccupation?: string;
    /** Customer status shown on the Customers page. Defaults to "active" when missing. */
    status?: CustomerStatus;
}


/* -------------------------------------------------------------------------- */
/*                                OWNERSHIP                                   */
/* -------------------------------------------------------------------------- */

/**
 * Connects a person with a property that they own.
 *
 * Ownership is a relationship, not a different type of person.
 */
export interface PropertyOwnership {
    id: string;

    propertyId: string;
    personId: string;

    registeredAt: string;
}

/**
 * A nominee relationship for a property.
 *
 * nomineePersonId points to another Person.
 *
 * The nominee may later become an owner/customer of another property
 * without creating another person record.
 */
export interface PropertyNominee {
    id: string;

    propertyId: string;

    ownerPersonId: string;
    nomineePersonId: string;

    nomineeRelation: Relation;
    nomineeRelationName: string;

    createdAt: string;
}


/**
 * Form-only shape for a nominee: the Person plus the relationship fields that
 * end up on PropertyNominee. Never stored as-is.
 */
export interface NomineeDraft {
    person: Person;
    relation: Relation;
    relationName: string;
}

/** What EditOwnerForm edits and hands back to the page. */
export interface OwnerEditData {
    owner: Person;
    registeredAt?: string;
    nominee: NomineeDraft | null;
}

/* -------------------------------------------------------------------------- */
/*                                  PAYMENT                                   */
/* -------------------------------------------------------------------------- */

export interface Payment {
    id?: string;
    propertyId: string;
    date: string;
    description: string;
    receiptNo: string;

    amount: number;
    type: PaymentType;
    status: PaymentStatus;
    method: PaymentMethod;
    notes?: string;
    /** Belongs to a cancelled sale: kept for the record, no longer counts. */
    cancelled?: boolean;
    /** Why it was voided, who did it, and whether a cheque bounced (status 'void'). */
    voidReason?: string;
    voidedBy?: string;
    bounced?: boolean;
    /** A cheque that has been cleared by the bank. */
    chequeClearedAt?: string;
}

/** What AddPaymentForm collects; the page adds `id` and `propertyId`. */
export type NewPayment = Omit<Payment, 'id' | 'propertyId' | 'cancelled' | 'voidReason' | 'voidedBy' | 'bounced' | 'chequeClearedAt'>;

/* -------------------------------------------------------------------------- */
/*                                 DOCUMENT                                   */
/* -------------------------------------------------------------------------- */
export interface Document {
    id?: string,
    propertyId: string;
    name: string;
    type: string;
    uploadedAt: string;
    url: string;
    mimeType?: string | null;
    size?: number | null;
    uploadedBy?: string | null;
    /** The plot's owner can download it from the portal. */
    sharedWithOwner?: boolean;
}

/* -------------------------------------------------------------------------- */
/*                                    NOTE                                    */
/* -------------------------------------------------------------------------- */

export interface Note {
    id?: string;
    propertyId: string;
    content: string;
    createdAt: string;
    createdBy: string;
}

/* -------------------------------------------------------------------------- */
/*                              INSTALLMENT PLAN                              */
/* -------------------------------------------------------------------------- */

export interface InstallmentPlan {
    id: string;

    propertyId: string;
    installmentType: InstallmentType;

    planYears: number;
    planStartDate: string; // ISO date, e.g. "2026-09-12"
    totalInstallments: number;
    paidInstallments: number;
    pendingInstallments: number;
    installmentAmount: number;
    nextDueDate?: string;
    nextDueAmount?: number;
}

/* -------------------------------------------------------------------------- */
/*                                  PROPERTY                                  */
/* -------------------------------------------------------------------------- */

/**
 * Property is one of the two primary entities in the application.
 *
 * People and properties exist independently.
 * Relationships connect them.
 */
export interface Property {
    id: string;
    number: string;
    size: string;
    block: string;
    street: string;
    status: PropertyStatus;
    dimensions: {
        width: number;
        length: number;
    };
    isParkFace: boolean;
    isCorner: boolean;
    /** Faces a 40-ft road. */
    isFortyFeet?: boolean;
    /** The society phase this plot is in. */
    projectId?: string | null;
}

/* -------------------------------------------------------------------------- */
/*                            PROPERTY DETAIL                                 */
/* -------------------------------------------------------------------------- */

/**
 * Data required by the Property Detail page.
 *
 * The property itself does not contain a duplicated OwnerDetail,
 * Customer, or Nominee object.
 *
 * Instead, the detail page resolves:
 *
 * Property
 *   → Ownership
 *       → Person
 *
 * and:
 *
 * Property
 *   → Nominee
 *       → Person
 */
export interface PropertyDetail extends Property {
    ownership?: PropertyOwnership;
    /** Resolved from ownership.personId (see getPropertyDetail). */
    owner?: Person;

    nominee?: PropertyNominee;
    /** Resolved from nominee.nomineePersonId (see getPropertyDetail). */
    nomineePerson?: Person;

    payments: Payment[];

    documents: Document[];

    notes: Note[];

    installmentPlan?: InstallmentPlan;
    financialData?: PropertyFinancialData,

    /** Installment-by-installment status, computed by the server. */
    schedule?: ScheduleRow[];
    /** Resale history, newest first. */
    transfers?: ApiTransfer[];
    cancellations?: ApiCancellation[];
}


export interface PropertyFinancialData {
    propertyId: string;
    ratePerMarla: number;
    totalAmount: number;
    downPayment: number;
    totalPaid?: number;
    pendingAmount?: number;
    parkFaceCharges?: number;
    cornerCharges?: number;
    bookingDate?: string;
    possessionDate?: string;
    priceIsAgreed?: boolean;
}


/* -------------------------------------------------------------------------- */
/*                                  SETTINGS                                  */
/* -------------------------------------------------------------------------- */

/** A single record: Read + Update + Reset to defaults. */
export interface AppSettings {
    companyName: string;
    companyPhone: string;
    companyEmail: string;
    companyAddress: string;

    /** Pre-filled in the booking / edit-plot form. */
    defaultRatePerMarla: number;
    defaultCornerPremium: number;
    defaultParkFacePremium: number;
    defaultInstallmentType: InstallmentType;
    defaultPlanYears: number;

    receiptPrefix: string;

    /** Monthly development / maintenance dues per marla; 0 = not billed. */
    duesRatePerMarla: number;
    /** Day of the month the dues are due. */
    duesDueDay: number;
    /** Printed on dues bills: how and where to pay. */
    billNote: string;
}

/* -------------------------------------------------------------------------- */
/*                                   REPORTS                                  */
/* -------------------------------------------------------------------------- */

/** A saved report definition. The report's rows are always computed live from the data. */
export interface SavedReport {
    id: string;
    name: string;
    type: ReportType;
    /** ISO dates, inclusive. Only used by report types that have a date column. */
    from?: string;
    to?: string;
    propertyStatus?: Property['status'] | 'all';
    createdAt: string;
}
