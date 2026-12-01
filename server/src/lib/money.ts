import { z } from 'zod';
import { Prisma } from '../generated/prisma/client.js';

export const Decimal = Prisma.Decimal;
export type Decimal = Prisma.Decimal;

export const ZERO = new Decimal(0);

/**
 * A money amount from a request body: a number or numeric string,
 * non-negative, at most 2 decimal places. Output is a string so it goes
 * straight into a Decimal without float rounding.
 */
export const moneySchema = z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .pipe(z.string().regex(/^\d{1,12}(\.\d{1,2})?$/, 'Must be a non-negative amount with at most 2 decimals'));

/** "YYYY-MM-DD" → Date at UTC midnight (matches Postgres DATE columns). */
export const dateSchema = z.iso.date().transform((s) => new Date(`${s}T00:00:00.000Z`));

export function toDateString(d: Date): string {
    return d.toISOString().slice(0, 10);
}

/** Anything a Decimal can be built from. */
export type DecimalValue = Decimal | string | number;
