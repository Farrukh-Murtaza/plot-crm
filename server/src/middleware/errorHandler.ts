import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '../generated/prisma/client.js';
import { AppError } from '../lib/errors.js';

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
            res.status(409).json({ error: 'A record with this value already exists', details: err.meta });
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
