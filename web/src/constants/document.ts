/** Must match DOCUMENT_TYPES in server/src/modules/documents/documents.routes.ts. */
export const DOCUMENT_TYPES = [
    'Allotment Letter', 'Booking Form', 'CNIC Copy', 'Transfer Deed', 'Payment Proof',
    'Possession Letter', 'NOC', 'Cancellation Letter', 'Other',
] as const;

export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp';
export const MAX_DOCUMENT_MB = 10;
