import { Router, type Response } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { confirmPayment, emailSlip, getReceipt, recordPayment, slipPdf } from './payments.service.js';

export const PAYMENT_TYPES = ['installment', 'booking', 'full_payment', 'penalty', 'transfer_fee', 'maintenance', 'other'] as const;
export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'cheque', 'online'] as const;

/** Mirrors the web app's NewPayment type. */
const NewPaymentBody = z.object({
    date: dateSchema,
    description: z.string().trim().min(1),
    receiptNo: z.string().trim().min(1),
    amount: moneySchema,
    type: z.enum(PAYMENT_TYPES),
    status: z.enum(['paid', 'pending', 'overdue']),
    method: z.enum(PAYMENT_METHODS),
    notes: z.string().trim().optional(),
});

/** Mounted at /api/properties/:propertyId/payments */
export const propertyPaymentsRouter = Router({ mergeParams: true });
propertyPaymentsRouter.use(authenticate);

propertyPaymentsRouter.get('/', requirePermission('payments:read'), async (req, res) => {
    const { propertyId } = req.params as { propertyId: string };
    res.json(
        await prisma.payment.findMany({
            where: { propertyId },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        }),
    );
});

propertyPaymentsRouter.post('/', requirePermission('payments:write'), async (req, res) => {
    const { propertyId } = req.params as { propertyId: string };
    const body = NewPaymentBody.parse(req.body);
    const payment = await prisma.$transaction((tx) =>
        recordPayment(tx, { ...body, propertyId, recordedById: currentUser(req).id }),
    );
    res.status(201).json(payment);
});

/** Mounted at /api/payments */
export const paymentsRouter = Router();
paymentsRouter.use(authenticate);

paymentsRouter.get('/:id/receipt', requirePermission('payments:read'), async (req, res) => {
    res.json(await getReceipt(idParam(req)));
});

/** Pending → paid (e.g. a cheque cleared). Posts it to the ledger. */
paymentsRouter.post('/:id/confirm', requirePermission('payments:write'), async (req, res) => {
    const body = z.object({ date: dateSchema.optional(), method: z.enum(PAYMENT_METHODS).optional() }).parse(req.body ?? {});
    res.json(await confirmPayment(idParam(req), { ...body, userId: currentUser(req).id }));
});

/** The payment slip as a PDF. `?download=1` saves it instead of opening it. */
paymentsRouter.get('/:id/slip', requirePermission('payments:read'), async (req, res) => {
    const { pdf, fileName } = await slipPdf(idParam(req), false);
    sendPdf(res, pdf, fileName, !!req.query.download);
});

/** Emails the slip to the customer (or `to`). */
paymentsRouter.post('/:id/slip/email', requirePermission('payments:write'), async (req, res) => {
    const { to } = z.object({ to: z.email().optional() }).parse(req.body ?? {});
    res.json(await emailSlip(idParam(req), to, currentUser(req).name));
});

export function sendPdf(res: Response, pdf: Buffer, fileName: string, download: boolean) {
    res.set({
        'Content-Type': 'application/pdf',
        'Content-Length': String(pdf.length),
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${fileName}"`,
        'Cache-Control': 'private, no-store',
    });
    res.end(pdf);
}
