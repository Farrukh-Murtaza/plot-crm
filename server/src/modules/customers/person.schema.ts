import { z } from 'zod';

// Same values as web/src/constants/contact.ts
export const TITLES = ['Mr.', 'Mrs.', 'Ms.', 'Miss', 'Dr.', 'Prof.'] as const;
export const RELATIONS = ['S/O', 'D/O', 'W/O', 'H/O', 'B/O'] as const;

/** Mirrors the web app's `Person` (without id). */
export const PersonBody = z.object({
    title: z.enum(TITLES),
    name: z.string().trim().min(1).max(120),
    cnic: z.string().trim().regex(/^\d{5}-\d{7}-\d$/, 'CNIC must look like 12345-1234567-1'),
    fatherHusband: z.enum(['father', 'husband']),
    fatherHusbandName: z.string().trim().min(1).max(120),
    email: z.email().optional().or(z.literal('').transform(() => undefined)),
    address: z.string().trim().min(1).max(500),
    phone: z.string().trim().min(7).max(20),
    whatsapp: z.string().trim().min(7).max(20),
    occupation: z.string().trim().min(1).max(60),
    customOccupation: z.string().trim().max(60).optional(),
    status: z.enum(['active', 'inactive']).optional(),
});
export type PersonInput = z.infer<typeof PersonBody>;

/** Either an existing customer, or a new one to create (matched by CNIC if it already exists). */
export const PersonRef = z.union([
    z.object({ personId: z.string().min(1) }),
    z.object({ person: PersonBody }),
]);
export type PersonRefInput = z.infer<typeof PersonRef>;

export const NomineeBody = z.object({
    nominee: PersonRef,
    relation: z.enum(RELATIONS),
    relationName: z.string().trim().min(1).max(120),
});
export type NomineeInput = z.infer<typeof NomineeBody>;
