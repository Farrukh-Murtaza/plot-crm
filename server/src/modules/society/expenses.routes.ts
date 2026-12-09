import { Router } from 'express';
import { z } from 'zod';
import type { Prisma } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO, dateSchema, moneySchema } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { formatDate } from '../../lib/dates.js';
import { idParam } from '../../lib/params.js';
import { authenticate, currentUser, requireAnyPermission, requirePermission } from '../../middleware/auth.js';
import { amendEntry, formatEntryNo, postJournalEntry, recordRevision, revisionsOf, reverseJournalEntry } from '../journal/journal.service.js';
import type { PaymentMethod } from '../../generated/prisma/client.js';
import { toDateString } from '../../lib/money.js';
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

/** A correction to a saved expense: only what changes, and why. paidBy "credit" = owed to the vendor. */
const EditBillBody = z.object({
    date: dateSchema.optional(),
    billNo: z.string().trim().max(60).nullable().optional(),
    description: z.string().trim().min(1).max(500).optional(),
    amount: moneySchema.optional(),
    vendorId: z.string().min(1).nullable().optional(),
    projectId: z.string().min(1).nullable().optional(),
    accountId: z.string().min(1).optional(),
    paidBy: z.enum([...PAYMENT_METHODS, 'credit']).optional(),
    reason: z.string().trim().min(3, 'Say why it is being changed').max(300),
});

const VoidBillBody = z.object({
    date: dateSchema.optional(),
    reason: z.string().trim().min(3, 'Say why it is being voided').max(300),
});

const BillQuery = z.object({
    vendorId: z.string().optional(),
    projectId: z.string().optional(),
    /** void: only voided ones. Otherwise voided bills are left out. */
    status: z.enum(['unpaid', 'paid', 'void']).optional(),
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

/** A bill with what's paid and owed. status: paid / partial / unpaid, or void (cancelled, owes nothing). */
const withBalance = <T extends Pick<BillRow, 'amount' | 'status' | 'payments'>>({ status: billStatus, ...b }: T) => {
    const paidAmount = b.payments.reduce((s, p) => s.plus(p.amount), ZERO);
    const status: 'void' | 'paid' | 'partial' | 'unpaid' =
        billStatus === 'VOID' ? 'void' : paidAmount.gte(b.amount) ? 'paid' : paidAmount.gt(0) ? 'partial' : 'unpaid';
    return { ...b, paidAmount, balance: status === 'void' ? ZERO : b.amount.minus(paidAmount), status };
};
export { withBalance as billWithBalance };

/* ---------------------------------- vendors --------------------------------- */

export const vendorsRouter = Router();
vendorsRouter.use(authenticate);

/** Vendors with what the society still owes each, and everything booked against them. */
vendorsRouter.get('/', requireAnyPermission('expenses:read', 'expenses:write', 'journal:write', 'accounts:read'), async (_req, res) => {
    const [vendors, bills, paid, booked] = await Promise.all([
        prisma.vendor.findMany({ orderBy: { name: 'asc' } }),
        prisma.bill.groupBy({ by: ['vendorId'], where: { vendorId: { not: null }, status: 'ACTIVE' }, _sum: { amount: true }, _count: { _all: true } }),
        prisma.billPayment.findMany({ where: { bill: { vendorId: { not: null }, status: 'ACTIVE' } }, select: { amount: true, bill: { select: { vendorId: true } } } }),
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
        status: q.status === 'void' ? 'VOID' : 'ACTIVE',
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
    res.json({ ...withBalance(bill), history: await revisionsOf({ entity: 'bill', entityId: bill.id }) });
});

type BillBodyT = z.infer<typeof BillBody>;

/** The head must be something money is spent on; vendor and project must exist. */
async function checkBillParts(tx: Prisma.TransactionClient, b: { accountId: string; vendorId?: string | null; projectId?: string | null }) {
    const account = await tx.account.findUnique({ where: { id: b.accountId } });
    if (!account || account.isGroup || !account.isActive) throw unprocessable('Choose an active expense or asset account');
    if (!['EXPENSE', 'ASSET'].includes(account.type)) throw unprocessable('Expenses go to an expense account, or an asset account for capital work');
    // Cash & bank (11xx) and customer receivables (1210–1230) are where money sits, not what it was spent on.
    if (account.code.startsWith('11') || ['1210', '1220', '1230'].includes(account.code)) {
        throw unprocessable('Choose what the money was spent on, not where it was paid from');
    }
    if (b.vendorId && !(await tx.vendor.findUnique({ where: { id: b.vendorId } }))) throw notFound('Vendor');
    if (b.projectId && !(await tx.project.findUnique({ where: { id: b.projectId } }))) throw notFound('Project');
    return account;
}

/** Record one bill / expense and post it to the books, inside the caller's transaction. */
async function createBill(tx: Prisma.TransactionClient, body: BillBodyT, userId: string) {
    const amount = new Decimal(body.amount);
    if (amount.lte(0)) throw unprocessable('The amount must be more than zero');
    if (!body.vendorId && !body.payNow) throw unprocessable('Choose the vendor this is owed to, or mark it as paid now');

    const account = await checkBillParts(tx, body);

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
        if (existing.status === 'VOID') throw conflict('This expense is void');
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

/* --------------------------- edit / void with history -------------------------- */

const pkr = (d: Decimal) => Number(d).toLocaleString('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** An expense in words, for its history. */
async function billSnapshot(tx: Prisma.TransactionClient, b: { date: Date; amount: Decimal; description: string; billNo: string | null; accountId: string; vendorId: string | null; projectId: string | null }, paidBy: string) {
    const [account, vendor, project] = await Promise.all([
        tx.account.findUnique({ where: { id: b.accountId }, select: { code: true, name: true } }),
        b.vendorId ? tx.vendor.findUnique({ where: { id: b.vendorId }, select: { name: true } }) : null,
        b.projectId ? tx.project.findUnique({ where: { id: b.projectId }, select: { name: true } }) : null,
    ]);
    return {
        date: toDateString(b.date),
        amount: pkr(b.amount),
        account: account ? `${account.code} ${account.name}` : b.accountId,
        vendor: vendor?.name ?? null,
        project: project?.name ?? null,
        billNo: b.billNo,
        paidBy: paidBy === 'credit' ? 'on credit (owed to vendor)' : paidBy.replace('_', ' '),
        description: b.description,
    };
}

/**
 * Edit an expense with history. Same bill; a change to the money or the head /
 * vendor / project reverses its voucher and posts the corrected one, linked.
 * Payments made later on a credit bill stay, so the amount can't drop below them.
 */
billsRouter.patch('/:id', requirePermission('expenses:edit'), async (req, res) => {
    const { reason, ...c } = EditBillBody.parse(req.body);
    const user = currentUser(req);
    const id = idParam(req);
    const bill = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "bills" WHERE "id" = ${id} FOR UPDATE`;
        const bill = await tx.bill.findUnique({ where: { id }, include: { payments: { orderBy: { date: 'asc' } } } });
        if (!bill) throw notFound('Expense');
        if (bill.status === 'VOID') throw conflict('This expense is void; record a new one instead');

        // Paid on the spot = a settlement with no voucher of its own; paid later = payments with vouchers.
        const nowPaid = bill.payments.find((p) => !p.journalEntryId);
        const later = bill.payments.filter((p) => p.journalEntryId);
        const laterPaid = later.reduce((s, p) => s.plus(p.amount), ZERO);
        const paidBy = nowPaid ? nowPaid.method : 'credit';

        const next = {
            date: c.date ?? bill.date,
            amount: c.amount !== undefined ? new Decimal(c.amount) : bill.amount,
            description: c.description ?? bill.description,
            billNo: c.billNo === undefined ? bill.billNo : c.billNo || null,
            accountId: c.accountId ?? bill.accountId,
            vendorId: c.vendorId === undefined ? bill.vendorId : c.vendorId,
            projectId: c.projectId === undefined ? bill.projectId : c.projectId,
        };
        const nextPaidBy = c.paidBy ?? paidBy;

        if (next.amount.lte(0)) throw unprocessable('The amount must be more than zero');
        await checkBillParts(tx, next);
        if (nextPaidBy === 'credit' && !next.vendorId) throw unprocessable('An expense on credit needs the vendor it is owed to');
        if (nextPaidBy !== paidBy && later.length) throw conflict('Payments have been made on this bill since; it can no longer switch between paid now and on credit');
        if (next.amount.lt(laterPaid)) throw unprocessable(`Rs ${pkr(laterPaid)} has already been paid on this bill, so the amount can't be less than that`);
        if (later[0] && next.date > later[0].date) throw unprocessable(`The date can't be after the first payment on it (${formatDate(later[0].date)})`);

        const before = await billSnapshot(tx, bill, paidBy);
        const after = await billSnapshot(tx, next, nextPaidBy);
        if (JSON.stringify(before) === JSON.stringify(after)) throw unprocessable('Nothing was changed');

        await tx.bill.update({ where: { id }, data: next });
        // Keep the "paid now" settlement in step with the bill.
        if (nextPaidBy === 'credit') {
            if (nowPaid) await tx.billPayment.delete({ where: { id: nowPaid.id } });
        } else if (nowPaid) {
            await tx.billPayment.update({ where: { id: nowPaid.id }, data: { date: next.date, amount: next.amount, method: nextPaidBy } });
        } else {
            await tx.billPayment.create({ data: { billId: id, date: next.date, amount: next.amount, method: nextPaidBy as PaymentMethod, createdById: user.id } });
        }

        const moneyChanged =
            next.date.getTime() !== bill.date.getTime() || !next.amount.equals(bill.amount) || next.accountId !== bill.accountId ||
            next.vendorId !== bill.vendorId || next.projectId !== bill.projectId || nextPaidBy !== paidBy;
        if (moneyChanged && bill.journalEntryId) {
            const entry = billEntry({
                billId: id, date: next.date, amount: next.amount.toFixed(2), accountId: next.accountId, projectId: next.projectId,
                description: next.description, billNo: next.billNo, paidNowBy: nextPaidBy === 'credit' ? null : (nextPaidBy as PaymentMethod), vendorId: next.vendorId,
            });
            const { entry: posted } = await amendEntry(
                tx,
                bill.journalEntryId,
                { date: entry.date, description: entry.description, reference: entry.reference, lines: entry.lines },
                { reason, userId: user.id, userName: user.name, entity: 'bill', entityId: id, before, after },
            );
            await tx.bill.update({ where: { id }, data: { journalEntryId: posted.id } });
        } else {
            if (bill.journalEntryId) {
                await tx.journalEntry.update({ where: { id: bill.journalEntryId }, data: { description: next.description, reference: next.billNo } });
            }
            await tx.revision.create({ data: { entity: 'bill', entityId: id, action: 'edit', before, after, reason, userId: user.id, userName: user.name } });
        }
        return tx.bill.findUniqueOrThrow({ where: { id }, include: billInclude });
    });
    res.json(withBalance(bill));
});

/**
 * Void an expense: its voucher and the vouchers of any payments on it are
 * reversed (on the void date), and it is kept, marked void, for the record.
 */
billsRouter.post('/:id/void', requirePermission('expenses:void'), async (req, res) => {
    const body = VoidBillBody.parse(req.body);
    const user = currentUser(req);
    const id = idParam(req);
    const bill = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "bills" WHERE "id" = ${id} FOR UPDATE`;
        const bill = await tx.bill.findUnique({ where: { id }, include: { payments: true } });
        if (!bill) throw notFound('Expense');
        if (bill.status === 'VOID') throw conflict('This expense is already void');
        const date = body.date ?? bill.date;
        const nowPaid = bill.payments.find((p) => !p.journalEntryId);
        const before = await billSnapshot(tx, bill, nowPaid ? nowPaid.method : 'credit');

        const entryIds = [bill.journalEntryId, ...bill.payments.map((p) => p.journalEntryId)].filter((x): x is string => !!x);
        let first: string | undefined;
        for (const entryId of entryIds) {
            const entry = await tx.journalEntry.findUniqueOrThrow({ where: { id: entryId } });
            if (entry.status === 'REVERSED') continue; // already undone by hand
            if (date < entry.date) throw unprocessable(`The void date can't be before ${formatEntryNo(entry.entryNo)} (${formatDate(entry.date)})`);
            const rev = await reverseJournalEntry(tx, entryId, { date, reason: `Expense void: ${body.reason}`, createdBy: user.id, allowAutomatic: true });
            first ??= rev.id;
        }
        await tx.bill.update({ where: { id }, data: { status: 'VOID' } });
        await recordRevision(tx, { entity: 'bill', entityId: id, action: 'void', before, reason: body.reason, userId: user.id, userName: user.name, reversalEntryId: first });
        return tx.bill.findUniqueOrThrow({ where: { id }, include: billInclude });
    });
    res.json(withBalance(bill));
});
