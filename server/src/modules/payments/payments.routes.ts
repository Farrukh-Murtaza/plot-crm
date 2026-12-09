import { Router, type Response } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { authenticate, can, currentUser, requireAnyPermission, requirePermission } from '../../middleware/auth.js';
import { AppError, unprocessable } from '../../lib/errors.js';
import { clearCheque, confirmPayment, editPayment, emailSlip, getReceipt, paymentHistory, recordPayment, slipPdf, voidPayment } from './payments.service.js';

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

/** A correction to a saved payment: only the fields that change, and why. */
const EditPaymentBody = z.object({
    date: dateSchema.optional(),
    amount: moneySchema.optional(),
    type: z.enum(PAYMENT_TYPES).optional(),
    method: z.enum(PAYMENT_METHODS).optional(),
    receiptNo: z.string().trim().min(1).optional(),
    description: z.string().trim().min(1).optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    reason: z.string().trim().min(3, 'Say why it is being changed').max(300),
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

const BulkPaymentsBody = z.object({
    rows: z
        .array(
            NewPaymentBody.omit({ status: true }).extend({
                propertyId: z.string().min(1, 'Choose a plot'),
                description: z.string().trim().max(300).optional(),
            }),
        )
        .min(1)
        .max(300),
});

/**
 * The day's collections in one go: each row is a received payment on a plot,
 * posted exactly like a single payment. All or nothing.
 */
paymentsRouter.post('/bulk', requirePermission('payments:write'), async (req, res) => {
    const { rows } = BulkPaymentsBody.parse(req.body);
    const seen = new Map<string, number>();
    rows.forEach((r, i) => {
        const first = seen.get(r.receiptNo.toLowerCase());
        if (first) throw unprocessable(`Row ${i + 1}: receipt no. ${r.receiptNo} is also on row ${first}`);
        seen.set(r.receiptNo.toLowerCase(), i + 1);
    });
    const taken = await prisma.payment.findMany({ where: { receiptNo: { in: rows.map((r) => r.receiptNo) } }, select: { receiptNo: true } });
    if (taken.length) {
        const i = rows.findIndex((r) => r.receiptNo === taken[0]!.receiptNo);
        throw unprocessable(`Row ${i + 1}: receipt no. ${taken[0]!.receiptNo} is already used`);
    }
    const userId = currentUser(req).id;
    const posted = await prisma.$transaction(async (tx) => {
        const out: { row: number; id: string; receiptNo: string }[] = [];
        for (const [i, r] of rows.entries()) {
            try {
                const p = await recordPayment(tx, {
                    ...r,
                    description: r.description || (r.type === 'installment' ? 'Installment' : 'Payment received'),
                    status: 'paid',
                    recordedById: userId,
                });
                out.push({ row: i + 1, id: p.id, receiptNo: p.receiptNo });
            } catch (err) {
                if (err instanceof Error) throw unprocessable(`Row ${i + 1}: ${err.message}`);
                throw err;
            }
        }
        return out;
    }, { timeout: 60_000 });
    res.status(201).json({ posted });
});

/** Cheques received but not yet cleared by the bank (still in Cheques in Hand). */
paymentsRouter.get('/uncleared-cheques', requirePermission('payments:read'), async (_req, res) => {
    res.json(
        await prisma.payment.findMany({
            where: { method: 'cheque', status: 'paid', chequeClearedAt: null, cancellationId: null, journalEntryId: { not: null } },
            orderBy: { date: 'asc' },
            include: {
                person: { select: { id: true, name: true } },
                property: { select: { id: true, number: true, block: true } },
            },
        }),
    );
});

paymentsRouter.get('/:id/receipt', requirePermission('payments:read'), async (req, res) => {
    res.json(await getReceipt(idParam(req)));
});

/** Edit with history: same payment and receipt no.; the voucher is corrected with a linked reversal. */
paymentsRouter.patch('/:id', requirePermission('payments:edit'), async (req, res) => {
    const { reason, ...changes } = EditPaymentBody.parse(req.body);
    const user = currentUser(req);
    res.json(await editPayment(idParam(req), changes, { reason, userId: user.id, userName: user.name }));
});

/** Who edited or voided this payment, when and why. */
paymentsRouter.get('/:id/history', requirePermission('payments:read'), async (req, res) => {
    res.json(await paymentHistory(idParam(req)));
});

/** Pending → paid (e.g. a cheque cleared). Posts it to the ledger. */
paymentsRouter.post('/:id/confirm', requirePermission('payments:write'), async (req, res) => {
    const body = z.object({ date: dateSchema.optional(), method: z.enum(PAYMENT_METHODS).optional() }).parse(req.body ?? {});
    res.json(await confirmPayment(idParam(req), { ...body, userId: currentUser(req).id }));
});

/** A received cheque cleared: moves it from Cheques in Hand to the bank. */
paymentsRouter.post('/:id/clear', requirePermission('payments:write'), async (req, res) => {
    const body = z.object({ date: dateSchema.optional() }).parse(req.body ?? {});
    res.json(await clearCheque(idParam(req), { ...body, userId: currentUser(req).id }));
});

/** Void a payment (wrong entry) or mark a cheque bounced: reverses it in the ledger. */
paymentsRouter.post('/:id/void', requireAnyPermission('payments:void', 'payments:write'), async (req, res) => {
    const body = z.object({
        reason: z.string().trim().min(3, 'Give a short reason').max(300),
        date: dateSchema.optional(),
        bounced: z.boolean().optional(),
    }).parse(req.body ?? {});
    // Recording a bounced cheque is everyday counter work; voiding a wrong entry is not.
    if (!body.bounced && !can(req, 'payments:void')) throw new AppError(403, 'You do not have access to this', { missing: ['payments:void'] });
    const user = currentUser(req);
    res.json(await voidPayment(idParam(req), { ...body, userId: user.id, userName: user.name }));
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
