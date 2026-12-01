/**
 * Customer portal: a CUSTOMER sees only plots they currently own, those
 * plots' payments, their installment schedule, and receipts of payments
 * they made. Every handler checks ownership; ids from the URL are never trusted.
 */
import { Router, type Request } from 'express';
import { idParam } from '../../lib/params.js';
import { prisma } from '../../lib/prisma.js';
import { AppError, notFound } from '../../lib/errors.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { getPropertyDetail, summarize } from '../properties/properties.service.js';
import { getReceipt } from '../payments/payments.service.js';

export const portalRouter = Router();
portalRouter.use(authenticate, requirePermission('portal:self'));

function myPersonId(req: Request): string {
    const personId = currentUser(req).personId;
    if (!personId) throw new AppError(403, 'This login is not linked to a customer');
    return personId;
}

/** 404 (not 403) for plots that aren't theirs, so plot ids can't be probed. */
async function assertOwns(personId: string, propertyId: string) {
    const owns = await prisma.propertyOwnership.findFirst({ where: { propertyId, personId, endedAt: null }, select: { id: true } });
    if (!owns) throw notFound('Property');
}

/** Fields a customer may see on a payment. */
const publicPayment = <T extends { id: string; date: Date; description: string; receiptNo: string; amount: unknown; type: string; status: string; method: string; personId: string | null; cancellationId: string | null }>(
    p: T,
    me: string,
) => ({
    id: p.id, date: p.date, description: p.description, receiptNo: p.receiptNo, amount: p.amount,
    type: p.type, status: p.status, method: p.method,
    /** The sale this payment belonged to was cancelled (refund handled separately). */
    cancelled: !!p.cancellationId,
    /** Receipts can be opened only for payments this customer made (not a previous owner's). */
    canViewReceipt: p.personId === me && p.status === 'paid',
});

portalRouter.get('/profile', async (req, res) => {
    const person = await prisma.person.findUniqueOrThrow({ where: { id: myPersonId(req) } });
    res.json(person);
});

portalRouter.get('/properties', async (req, res) => {
    const me = myPersonId(req);
    const ownerships = await prisma.propertyOwnership.findMany({
        where: { personId: me, endedAt: null },
        include: { property: { include: { financials: true, installmentPlan: true, payments: true } } },
        orderBy: { registeredAt: 'asc' },
    });
    res.json(
        ownerships.map(({ property: { payments, financials, installmentPlan, ...plot }, registeredAt }) => {
            const { schedule: _s, ...summary } = summarize({ payments, financials, installmentPlan });
            return { ...plot, registeredAt, summary };
        }),
    );
});

portalRouter.get('/properties/:id', async (req, res) => {
    const me = myPersonId(req);
    await assertOwns(me, idParam(req));
    const detail = await getPropertyDetail(idParam(req), { includeInternal: false });
    res.json({ ...detail, payments: detail.payments.map((p) => publicPayment(p, me)) });
});

portalRouter.get('/payments', async (req, res) => {
    const me = myPersonId(req);
    const payments = await prisma.payment.findMany({
        where: { personId: me },
        include: { property: { select: { id: true, number: true, block: true } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    res.json(payments.map((p) => ({ ...publicPayment(p, me), property: p.property })));
});

/** Payment slip / receipt: only for payments this customer made. */
portalRouter.get('/payments/:id/receipt', async (req, res) => {
    const me = myPersonId(req);
    const payment = await prisma.payment.findFirst({ where: { id: idParam(req), personId: me, status: 'paid' }, select: { id: true } });
    if (!payment) throw notFound('Payment');
    const receipt = await getReceipt(payment.id);
    const { journalEntryId: _j, recordedById: _r, notes: _n, ...pay } = receipt.payment;
    res.json({ ...receipt, payment: pay, voucherNo: undefined });
});
