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
import { getReceipt, slipPdf } from '../payments/payments.service.js';
import { sendPdf } from '../payments/payments.routes.js';
import { buildStatement } from '../properties/statement.service.js';
import { duesByPlot } from '../society/dues.service.js';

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
    const dues = new Map((await duesByPlot(ownerships.map((o) => o.propertyId))).map((d) => [d.propertyId, d]));
    res.json(
        ownerships.map(({ property: { payments, financials, installmentPlan, ...plot }, registeredAt }) => {
            const { schedule: _s, ...summary } = summarize({ payments, financials, installmentPlan });
            const d = dues.get(plot.id);
            return { ...plot, registeredAt, summary, dues: d ? { balance: d.balance, unpaidMonths: d.unpaidMonths, oldestUnpaid: d.oldestUnpaid } : null };
        }),
    );
});

portalRouter.get('/properties/:id', async (req, res) => {
    const me = myPersonId(req);
    await assertOwns(me, idParam(req));
    const detail = await getPropertyDetail(idParam(req), { includeInternal: false });
    const [[dues], documents] = await Promise.all([
        duesByPlot([detail.id]),
        prisma.document.findMany({
            where: { propertyId: detail.id, sharedWithOwner: true },
            select: { id: true, name: true, type: true, mimeType: true, size: true, uploadedAt: true },
            orderBy: { uploadedAt: 'desc' },
        }),
    ]);
    res.json({
        ...detail,
        // A cancelled earlier booking was someone else's: not shown.
        payments: detail.payments.filter((p) => !p.cancellationId).map((p) => publicPayment(p, me)),
        dues: dues ?? null,
        documents,
    });
});

/** The slip PDF of a payment this customer made. */
portalRouter.get('/payments/:id/slip', async (req, res) => {
    const me = myPersonId(req);
    const payment = await prisma.payment.findFirst({ where: { id: idParam(req), personId: me, status: 'paid' }, select: { id: true } });
    if (!payment) throw notFound('Payment');
    const { pdf, fileName } = await slipPdf(payment.id, true);
    sendPdf(res, pdf, fileName, !!req.query.download);
});

/** Account statement of a plot the customer owns. */
portalRouter.get('/properties/:id/statement', async (req, res) => {
    const me = myPersonId(req);
    await assertOwns(me, idParam(req));
    const statement = await buildStatement(idParam(req));
    // Receipt numbers of earlier owners' payments stay visible (they count toward the plot), but not whose they were.
    res.json({
        ...statement,
        pricePayments: statement.pricePayments.map(({ personId, ...p }) => ({ ...p, mine: personId === me })),
        otherPayments: statement.otherPayments.filter((p) => p.personId === me).map(({ personId: _p, ...p }) => p),
    });
});

/** A document the office shared, on a plot the customer owns. */
portalRouter.get('/documents/:id/file', async (req, res) => {
    const me = myPersonId(req);
    const doc = await prisma.document.findUnique({ where: { id: idParam(req) }, include: { file: true } });
    if (!doc?.file || !doc.sharedWithOwner) throw notFound('Document');
    await assertOwns(me, doc.propertyId);
    res.set({
        'Content-Type': doc.mimeType ?? 'application/octet-stream',
        'Content-Length': String(doc.file.data.length),
        'Content-Disposition': `${req.query.download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        'Cache-Control': 'private, no-store',
    });
    res.end(Buffer.from(doc.file.data));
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
