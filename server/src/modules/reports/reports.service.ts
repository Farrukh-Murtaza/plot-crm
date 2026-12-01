import { prisma } from '../../lib/prisma.js';
import { ZERO } from '../../lib/money.js';
import { summarize } from '../properties/properties.service.js';

/** Dashboard numbers. "This month" is the calendar month in UTC, matching DATE columns. */
export async function getOverview(today = new Date()) {
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const nextMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1));

    const [byStatus, customers, received, pending] = await Promise.all([
        prisma.property.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.person.count({ where: { ownerships: { some: { endedAt: null } } } }),
        prisma.payment.aggregate({
            where: { status: 'paid', date: { gte: monthStart, lt: nextMonth } },
            _sum: { amount: true },
            _count: { _all: true },
        }),
        prisma.payment.aggregate({ where: { status: { in: ['pending', 'overdue'] } }, _sum: { amount: true }, _count: { _all: true } }),
    ]);

    const properties = { total: 0, available: 0, reserved: 0, sold: 0, pending: 0 };
    for (const row of byStatus) {
        properties[row.status] = row._count._all;
        properties.total += row._count._all;
    }

    return {
        properties,
        customers,
        receivedThisMonth: { amount: received._sum.amount ?? ZERO, count: received._count._all, from: monthStart },
        unclearedPayments: { amount: pending._sum.amount ?? ZERO, count: pending._count._all },
    };
}

/**
 * All plots with current owner, terms, payments and summary in one query.
 * A society has at most a few thousand plots, so this stays small.
 */
export async function getPortfolio() {
    const rows = await prisma.property.findMany({
        include: {
            ownerships: { where: { endedAt: null }, take: 1, include: { person: true } },
            financials: true,
            installmentPlan: true,
            payments: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
        },
    });
    rows.sort((a, b) => a.block.localeCompare(b.block) || a.number.localeCompare(b.number, undefined, { numeric: true }));

    return rows.map(({ ownerships, ...p }) => {
        const { schedule: _s, ...summary } = summarize(p);
        return { ...p, owner: ownerships[0]?.person ?? null, summary };
    });
}

/**
 * Trial balance as of a date: every posting account with a non-zero balance,
 * shown in the debit or credit column. Total debits must equal total credits.
 */
export async function getTrialBalance(asOf?: Date) {
    const sums = await prisma.journalLine.groupBy({
        by: ['accountId'],
        where: asOf ? { entry: { date: { lte: asOf } } } : {},
        _sum: { debit: true, credit: true },
    });

    const accounts = await prisma.account.findMany({
        where: { id: { in: sums.map((s) => s.accountId) } },
        select: { id: true, code: true, name: true, type: true, normalBalance: true },
    });
    const byId = new Map(accounts.map((a) => [a.id, a]));

    let totalDebit = ZERO;
    let totalCredit = ZERO;

    const rows = sums
        .flatMap((s) => {
            const account = byId.get(s.accountId);
            if (!account) return [];
            const net = (s._sum.debit ?? ZERO).minus(s._sum.credit ?? ZERO);
            if (net.isZero()) return [];

            const debit = net.gt(0) ? net : ZERO;
            const credit = net.lt(0) ? net.negated() : ZERO;
            totalDebit = totalDebit.plus(debit);
            totalCredit = totalCredit.plus(credit);
            return [{ ...account, debit, credit }];
        })
        .sort((a, b) => a.code.localeCompare(b.code));

    return {
        asOf: asOf ?? null,
        rows,
        totalDebit,
        totalCredit,
        isBalanced: totalDebit.equals(totalCredit),
    };
}
