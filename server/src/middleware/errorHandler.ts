import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';

/** Unique indexes users can hit through a form, keyed by Postgres index name. */
const UNIQUE_MESSAGES: Record<string, string> = {
    people_cnic_key: 'A customer with this CNIC already exists',
    payments_receiptNo_key: 'This receipt number has already been used',
    users_email_key: 'A login with this email already exists',
    users_phone_key: 'A login with this mobile number already exists',
    users_personId_key: 'This customer already has a portal login',
    properties_block_number_key: 'A plot with this block and number already exists',
    accounts_code_key: 'An account with this code already exists',
};

/**
 * Prisma 7 with a driver adapter reports the index name under
 * meta.driverAdapterError.cause.constraint.index (older engines used meta.target).
 */
function uniqueViolationMessage(meta: unknown): string {
    const text = JSON.stringify(meta ?? {});
    const hit = Object.keys(UNIQUE_MESSAGES).find((index) => text.includes(`"${index}"`) || text.includes(`\\"${index}\\"`));
    return hit ? UNIQUE_MESSAGES[hit]! : 'A record with this value already exists';
}

export const notFoundHandler: RequestHandler = (req, res) => {
    res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof AppError) {
        res.status(err.status).json({ error: err.message, details: err.details });
        return;
    }

    if (err instanceof ZodError) {
        res.status(400).json({
            error: 'Validation failed',
            details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
        });
        return;
    }

    if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === 'P2002') {
            res.status(409).json({ error: uniqueViolationMessage(err.meta), details: err.meta });
            return;
        }
        if (err.code === 'P2025') {
            res.status(404).json({ error: 'Record not found' });
            return;
        }
        if (err.code === 'P2003') {
            res.status(409).json({ error: 'This record is still referenced by other records', details: err.meta });
            return;
        }
    }

    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
};
