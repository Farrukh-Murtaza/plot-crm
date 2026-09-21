// src/types/index.ts
import type { Title, Relation, Occupation } from '../constants/contact';
import type { PaymentType, PaymentMethod, PaymentStatus } from '../constants/payment';
import type { PropertyStatus } from '../constants/property';
import type { InstallmentType } from '../utils/installments';

export type Theme = "light" | "dark";

export interface Person {
    id?: string;
    title: Title;
    name: string;
    cnic: string;
    phone: string;
    email?: string;
    address: string;
}

export interface OwnerDetail extends Person {
    relation: Relation;
    relationName: string;
    whatsapp: string;
    occupation: Occupation;
    customOccupation?: string;
    nominee: NomineeDetail | null;
    joinDate?: string;
}

export interface NomineeDetail extends Person {
    relation: Relation;
    relationName: string;
}

export interface Payment {
    id?: string;
    date: string;
    description: string;
    receiptNo: string;
    amount: number;
    type: PaymentType;
    status: PaymentStatus;
    method: PaymentMethod;
    notes?: string;
}

export interface Document {
    id?: string,
    name: string;
    type: string;
    uploadedAt: string;
    url: string;
}
export interface Note {
    id?: string;
    content: string;
    createdAt: string;
    createdBy: string;
}

export interface InstallmentPlan {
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
}

export interface PropertyMap extends Property {
    totalAmount: number;
    owner?: {
        name: string;
        phone: string;
        cnic: string;
    };
    bookingDate?: string;
    totalPaid?: number;
    pendingAmount?: number;
}

export interface PropertyDetail extends Property {

    // Pricing
    ratePerMarla: number;
    totalAmount: number;
    downPayment: number;
    totalPaid: number;
    pendingAmount: number;

    // Owner Detail & Payments
    owner: OwnerDetail;
    payments: Payment[];

    // Premium features
    isParkFace: boolean;
    parkFaceCharges?: number;
    isCorner: boolean;
    cornerCharges?: number;

    // Installment Plan
    installmentPlan: InstallmentPlan;
    bookingDate: string;
    possessionDate?: string;
    documents: Document[];
    notes: Note[];
}
