import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO, dateSchema, moneySchema } from '../../lib/money.js';
import { notFound, unprocessable } from '../../lib/errors.js';
import { idParam } from '../../lib/params.js';
import { authenticate, currentUser, requireAnyPermission, requirePermission } from '../../middleware/auth.js';
import { postJournalEntry } from '../journal/journal.service.js';
import { billEntry, billPaymentEntry } from '../posting/postingRules.js';
import { PAYMENT_METHODS } from '../payments/payments.routes.js';

const VendorBody = z.object({
    name: z.string().trim().min(1).max(120),
    phone: z.string().trim().max(40).nullable().optional(),
    cnicNtn: z.string().trim().max(40).nullable().optional(),
    address: z.string().trim().max(300).nullable().optional(),
    category: z.string().trim().max(60).nullable().optional(),
    notes: z.string().trim().max(1000).nullable().optional(),
    isActive: z.boolean().optional(),
});

const BillBody = z.object({
    date: dateSchema,
    billNo: z.string().trim().max(60).optional(),
    description: z.string().trim().min(1).max(500),
    amount: moneySchema,
    vendorId: z.string().min(1).optional(),
    projectId: z.string().min(1).optional(),
    accountId: z.string().min(1),
    /** Paid on the spot. Leave out to record it as owed to the vendor. */
    payNow: z.object({ method: z.enum(PAYMENT_METHODS), reference: z.string().trim().max(100).optional() }).optional(),
});

const PayBody = z.object({
    date: dateSchema,
    amount: moneySchema,
    method: z.enum(PAYMENT_METHODS),
    reference: z.string().trim().max(100).optional(),
});

const BillQuery = z.object({
    vendorId: z.string().optional(),
    projectId: z.string().optional(),
    status: z.enum(['unpaid', 'paid']).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const billInclude = {
    vendor: { select: { id: true, name: true } },
    project: { select: { id: true, name: true } },
    account: { select: { id: true, code: true, name: true } },
    payments: { orderBy: { date: 'asc' } },
    createdBy: { select: { name: true } },
} as const;

type BillRow = Prisma.BillGetPayload<{ include: typeof billInclude }>;

const withBalance = (b: BillRow) => {
    const paidAmount = b.payments.reduce((s, p) => s.plus(p.amount), ZERO);
    return { ...b, paidAmount, balance: b.amount.minus(paidAmount), status: paidAmount.gte(b.amount) ? 'paid' : paidAmount.gt(0) ? 'partial' : 'unpaid' };
};

/* ---------------------------------- vendors --------------------------------- */

export const vendorsRouter = Router();
vendorsRouter.use(authenticate);

/** Vendors with what the society still owes each, and everything booked against them. */
vendorsRouter.get('/', requireAnyPermission('expenses:read', 'expenses:write', 'journal:write', 'accounts:read'), async (_req, res) => {
    const [vendors, bills, paid, booked] = await Promise.all([
        prisma.vendor.findMany({ orderBy: { name: 'asc' } }),
        prisma.bill.groupBy({ by: ['vendorId'], where: { vendorId: { not: null } }, _sum: { amount: true }, _count: { _all: true } }),
        prisma.billPayment.findMany({ where: { bill: { vendorId: { not: null } } }, select: { amount: true, bill: { select: { vendorId: true } } } }),
        prisma.journalLine.groupBy({ by: ['vendorId'], where: { vendorId: { not: null } }, _sum: { debit: true, credit: true }, _count: { _all: true } }),
    ]);
    const bookedBy = new Map(booked.map((b) => [b.vendorId!, { amount: (b._sum.debit ?? ZERO).minus(b._sum.credit ?? ZERO), count: b._count._all }]));
    const billed = new Map(bills.map((b) => [b.vendorId!, { amount: b._sum.amount ?? ZERO, count: b._count._all }]));
    const paidBy = new Map<string, Decimal>();
    for (const p of paid) paidBy.set(p.bill.vendorId!, (paidBy.get(p.bill.vendorId!) ?? ZERO).plus(p.amount));
    res.json(vendors.map((v) => {
        const total = billed.get(v.id)?.amount ?? ZERO;
        const paidAmount = paidBy.get(v.id) ?? ZERO;
        return {
            ...v, billCount: billed.get(v.id)?.count ?? 0, billed: total, paid: paidAmount, outstanding: total.minus(paidAmount),
            booked: bookedBy.get(v.id)?.amount ?? ZERO, bookedCount: bookedBy.get(v.id)?.count ?? 0,
        };
    }));
});

vendorsRouter.post('/', requirePermission('vendors:manage'), async (req, res) => {
    res.status(201).json(await prisma.vendor.create({ data: VendorBody.parse(req.body) }));
});

vendorsRouter.patch('/:id', requirePermission('vendors:manage'), async (req, res) => {
    res.json(await prisma.vendor.update({ where: { id: idParam(req) }, data: VendorBody.partial().parse(req.body) }));
});

/**
 * A payee's party ledger: every amount booked against them, across all heads
 * (Masjid, Roads, File Work…), with totals per head.
 */
vendorsRouter.get('/:id/ledger', requireAnyPermission('expenses:read', 'accounts:read'), async (req, res) => {
    const id = idParam(req);
    const range = z.object({ from: dateSchema.optional(), to: dateSchema.optional() }).parse(req.query);
    const vendor = await prisma.vendor.findUnique({ where: { id } });
    if (!vendor) throw notFound('Vendor');
    const lines = await prisma.journalLine.findMany({
        where: { vendorId: id, entry: { date: { gte: range.from, lte: range.to } } },
        include: {
            entry: { select: { id: true, entryNo: true, date: true, description: true, reference: true, checkedAt: true } },
            account: { select: { id: true, code: true, name: true } },
            project: { select: { id: true, name: true } },
        },
        orderBy: [{ entry: { date: 'asc' } }, { entry: { entryNo: 'asc' } }, { lineNo: 'asc' }],
    });
    let running = ZERO;
    const byHead = new Map<string, { account: { id: string; code: string; name: string }; amount: Decimal; count: number }>();
    const rows = lines.map((l) => {
        const amount = l.debit.minus(l.credit);
        running = running.plus(amount);
        const h = byHead.get(l.accountId) ?? { account: l.account, amount: ZERO, count: 0 };
        h.amount = h.amount.plus(amount);
        h.count++;
        byHead.set(l.accountId, h);
        return {
            entryId: l.entry.id, entryNo: l.entry.entryNo, date: l.entry.date, description: l.entry.description, memo: l.memo,
            reference: l.entry.reference, checkedAt: l.entry.checkedAt, account: l.account, project: l.project, amount, balance: running,
        };
    });
    res.json({ vendor, total: running, heads: [...byHead.values()].sort((a, b) => b.amount.cmp(a.amount)), rows });
});

/* ----------------------------------- bills ---------------------------------- */

export const billsRouter = Router();
billsRouter.use(authenticate);

billsRouter.get('/', requireAnyPermission('expenses:read', 'accounts:read'), async (req, res) => {
    const q = BillQuery.parse(req.query);
    const where: Prisma.BillWhereInput = {
        vendorId: q.vendorId,
        // A phase's expenses include its development works.
        ...(q.projectId && { OR: [{ projectId: q.projectId }, { project: { parentId: q.projectId } }] }),
        date: { gte: q.from, lte: q.to },
        ...(q.q && { AND: [{ OR: [
            { description: { contains: q.q, mode: 'insensitive' } },
            { billNo: { contains: q.q, mode: 'insensitive' } },
            { vendor: { name: { contains: q.q, mode: 'insensitive' } } },
        ] }] }),
    };
    // Paid / unpaid depends on payments, so filter after loading (bills are few hundred a year).
    const all = (await prisma.bill.findMany({ where, include: billInclude, orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] })).map(withBalance);
    const filtered = q.status === 'paid' ? all.filter((b) => b.status === 'paid') : q.status === 'unpaid' ? all.filter((b) => b.status !== 'paid') : all;
    const totals = filtered.reduce((t, b) => ({ amount: t.amount.plus(b.amount), balance: t.balance.plus(b.balance) }), { amount: ZERO, balance: ZERO });
    res.json({
        total: filtered.length,
        page: q.page,
        pageSize: q.pageSize,
        totals,
        items: filtered.slice((q.page - 1) * q.pageSize, q.page * q.pageSize),
    });
});

billsRouter.get('/:id', requireAnyPermission('expenses:read', 'accounts:read'), async (req, res) => {
    const bill = await prisma.bill.findUnique({ where: { id: idParam(req) }, include: billInclude });
    if (!bill) throw notFound('Bill');
    res.json(withBalance(bill));
});

type BillBodyT = z.infer<typeof BillBody>;

/** Record one bill / expense and post it to the books, inside the caller's transaction. */
async function createBill(tx: Prisma.TransactionClient, body: BillBodyT, userId: string) {
    const amount = new Decimal(body.amount);
    if (amount.lte(0)) throw unprocessable('The amount must be more than zero');
    if (!body.vendorId && !body.payNow) throw unprocessable('Choose the vendor this is owed to, or mark it as paid now');

    const account = await tx.account.findUnique({ where: { id: body.accountId } });
    if (!account || account.isGroup || !account.isActive) throw unprocessable('Choose an active expense or asset account');
    if (!['EXPENSE', 'ASSET'].includes(account.type)) throw unprocessable('Expenses go to an expense account, or an asset account for capital work');
    // Cash & bank (11xx) and customer receivables (1210–1230) are where money sits, not what it was spent on.
    if (account.code.startsWith('11') || ['1210', '1220', '1230'].includes(account.code)) {
        throw unprocessable('Choose what the money was spent on, not where it was paid from');
    }
    if (body.vendorId && !(await tx.vendor.findUnique({ where: { id: body.vendorId } }))) throw notFound('Vendor');
    if (body.projectId && !(await tx.project.findUnique({ where: { id: body.projectId } }))) throw notFound('Project');

    const created = await tx.bill.create({
        data: {
            date: body.date, billNo: body.billNo || null, description: body.description, amount,
            vendorId: body.vendorId ?? null, projectId: body.projectId ?? null, accountId: account.id, createdById: userId,
        },
    });
    const entry = await postJournalEntry(tx, {
        ...billEntry({
            billId: created.id, date: body.date, amount: amount.toFixed(2), accountId: account.id, projectId: created.projectId,
            description: body.description, billNo: created.billNo, paidNowBy: body.payNow?.method ?? null, vendorId: created.vendorId,
        }),
        createdBy: userId,
    });
    await tx.bill.update({ where: { id: created.id }, data: { journalEntryId: entry.id } });
    if (body.payNow) {
        // The bill's own entry already moved the money; this just records that it's settled.
        await tx.billPayment.create({
            data: { billId: created.id, date: body.date, amount, method: body.payNow.method, reference: body.payNow.reference || null, createdById: userId },
        });
    }
    return { id: created.id, entryNo: entry.entryNo, journalEntryId: entry.id };
}

billsRouter.post('/', requirePermission('expenses:write'), async (req, res) => {
    const body = BillBody.parse(req.body);
    const userId = currentUser(req).id;
    const bill = await prisma.$transaction(async (tx) => {
        const { id } = await createBill(tx, body, userId);
        return tx.bill.findUniqueOrThrow({ where: { id }, include: billInclude });
    });
    res.status(201).json(withBalance(bill));
});

/** Many expenses at once (one row each, as in the cash book): all saved, or none. */
billsRouter.post('/bulk', requirePermission('expenses:write'), async (req, res) => {
    const { rows } = z.object({ rows: z.array(BillBody).min(1).max(300) }).parse(req.body);
    const userId = currentUser(req).id;
    const recorded = await prisma.$transaction(async (tx) => {
        const out: { row: number; id: string; entryNo: number; journalEntryId: string }[] = [];
        for (const [i, row] of rows.entries()) {
            try {
                out.push({ row: i + 1, ...(await createBill(tx, row, userId)) });
            } catch (err) {
                if (err instanceof Error) throw unprocessable(`Row ${i + 1}: ${err.message.replace(/^Line \d+: /, '')}`);
                throw err;
            }
        }
        return out;
    }, { timeout: 60_000 });
    res.status(201).json({ recorded });
});

/** Pay all or part of a bill recorded on credit. */
billsRouter.post('/:id/payments', requirePermission('expenses:write'), async (req, res) => {
    const body = PayBody.parse(req.body);
    const userId = currentUser(req).id;
    const bill = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "bills" WHERE "id" = ${idParam(req)} FOR UPDATE`;
        const existing = await tx.bill.findUnique({ where: { id: idParam(req) }, include: billInclude });
        if (!existing) throw notFound('Bill');
        const { balance } = withBalance(existing);
        const amount = new Decimal(body.amount);
        if (amount.lte(0)) throw unprocessable('The amount must be more than zero');
        if (amount.gt(balance)) throw unprocessable(`Only ${balance.toFixed(2)} is still owed on this bill`);
        if (body.date < existing.date) throw unprocessable('The payment date is before the bill date');

        const payment = await tx.billPayment.create({
            data: { billId: existing.id, date: body.date, amount, method: body.method, reference: body.reference || null, createdById: userId },
        });
        const entry = await postJournalEntry(tx, {
            ...billPaymentEntry({
                paymentId: payment.id, date: body.date, amount: amount.toFixed(2), method: body.method,
                reference: payment.reference, projectId: existing.projectId,
                description: `Paid ${existing.vendor?.name ?? 'vendor'}: ${existing.description}`,
            }),
            createdBy: userId,
        });
        await tx.billPayment.update({ where: { id: payment.id }, data: { journalEntryId: entry.id } });
        return tx.bill.findUniqueOrThrow({ where: { id: existing.id }, include: billInclude });
    });
    res.status(201).json(withBalance(bill));
});
