import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { confirmPayment, getReceipt, recordPayment } from './payments.service.js';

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
