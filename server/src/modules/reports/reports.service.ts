import { prisma } from '../../lib/prisma.js';
import { ZERO } from '../../lib/money.js';
import { summarize } from '../properties/properties.service.js';
import { MISSING_DETAILS_WHERE, findDuplicates } from '../customers/customerQuality.js';
import type { AccountType } from '../../generated/prisma/client.js';
import type { Decimal } from '../../lib/money.js';
import { netByAccount, rollUp } from '../accounts/accounts.service.js';

/** What the caller may see on the dashboard: counts always; money and books only with the right permission. */
export interface OverviewAccess {
    money: boolean;
    books: boolean;
}

/**
 * Dashboard numbers. "This month" is the calendar month in UTC, matching DATE columns.
 * Money and book figures are left out (null) when the caller may not see them, so
 * they never leave the server.
 */
export async function getOverview(access: OverviewAccess, today = new Date()) {
    const y = today.getUTCFullYear(), m = today.getUTCMonth();
    const dayStart = new Date(Date.UTC(y, m, today.getUTCDate()));
    const dayEnd = new Date(dayStart.getTime() + 86_400_000);
    const monthStart = new Date(Date.UTC(y, m, 1));
    const nextMonth = new Date(Date.UTC(y, m + 1, 1));
    const seriesStart = new Date(Date.UTC(y, m - 5, 1));
    const paidIn = (gte: Date, lt: Date) =>
        prisma.payment.aggregate({ where: { status: 'paid', date: { gte, lt } }, _sum: { amount: true }, _count: { _all: true } });

    const [byStatus, customers, receivedToday, monthly, pending, cheques, missingDetails, duplicates, newEnquiries, onSale, books] = await Promise.all([
        prisma.property.groupBy({ by: ['status'], _count: { _all: true } }),
        prisma.person.count({ where: { ownerships: { some: { endedAt: null } } } }),
        paidIn(dayStart, dayEnd),
        prisma.$queryRaw<{ month: string; amt: string; n: number }[]>`
            SELECT to_char(date, 'YYYY-MM') AS month, coalesce(sum(amount), 0)::text AS amt, count(*)::int AS n
            FROM payments WHERE status = 'paid' AND date >= ${seriesStart} AND date < ${nextMonth}
            GROUP BY 1`,
        prisma.payment.aggregate({ where: { status: { in: ['pending', 'overdue'] } }, _sum: { amount: true }, _count: { _all: true } }),
        // Same rule as GET /payments/uncleared-cheques.
        prisma.payment.aggregate({
            where: { method: 'cheque', status: 'paid', chequeClearedAt: null, cancellationId: null, journalEntryId: { not: null } },
            _sum: { amount: true }, _count: { _all: true },
        }),
        prisma.person.count({ where: MISSING_DETAILS_WHERE }),
        findDuplicates(),
        prisma.enquiry.count({ where: { status: 'NEW' } }),
        prisma.property.findMany({
            where: { financials: { isNot: null }, status: { in: ['sold', 'reserved'] } },
            include: { financials: true, installmentPlan: true, payments: true },
        }),
        access.books ? booksSnapshot(monthStart, nextMonth) : null,
    ]);

    const properties = { total: 0, available: 0, reserved: 0, sold: 0, pending: 0 };
    for (const row of byStatus) {
        properties[row.status] = row._count._all;
        properties.total += row._count._all;
    }

    // What buyers still owe, and installments past their due date.
    let owed = ZERO;
    let overdueAmount = ZERO;
    let overdueCount = 0;
    let overduePlots = 0;
    for (const p of onSale) {
        const s = summarize(p);
        if (s.pendingAmount) owed = owed.plus(s.pendingAmount);
        const late = s.schedule.filter((x) => x.status === 'overdue');
        if (late.length) overduePlots++;
        overdueCount += late.length;
        for (const x of late) overdueAmount = overdueAmount.plus(x.balance);
    }

    // Received per calendar month, oldest first, with empty months as zero.
    const collections = Array.from({ length: 6 }, (_, i) => {
        const d = new Date(Date.UTC(y, m - 5 + i, 1));
        const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
        const row = monthly.find((r) => r.month === key);
        return { month: key, amount: row?.amt ?? '0', count: row?.n ?? 0 };
    });
    const thisMonth = collections[5]!;
    const lastMonth = collections[4]!;

    return {
        properties,
        customers,
        missingDetails,
        duplicateGroups: duplicates.length,
        newEnquiries,
        overdueInstallments: { count: overdueCount, plots: overduePlots },
        unclearedPayments: { count: pending._count._all },
        chequesWaiting: { count: cheques._count._all },
        money: access.money
            ? {
                receivedToday: { amount: receivedToday._sum.amount ?? ZERO, count: receivedToday._count._all, from: dayStart },
                receivedThisMonth: { amount: thisMonth.amount, count: thisMonth.count, from: monthStart },
                receivedLastMonth: { amount: lastMonth.amount, count: lastMonth.count },
                collections,
                unclearedPayments: pending._sum.amount ?? ZERO,
                chequesWaiting: cheques._sum.amount ?? ZERO,
                owedOnSales: { amount: owed, plots: onSale.length },
                overdueInstallments: overdueAmount,
            }
            : null,
        books,
    };
}

/** Cash, bank, this month's spending, the biggest heads and what still waits in Unclassified. */
async function booksSnapshot(monthStart: Date, nextMonth: Date) {
    const [balances, month, heads, monthHeads] = await Promise.all([
        prisma.$queryRaw<{ id: string; code: string; name: string; bal: string }[]>`
            SELECT a.id, a.code, a.name, coalesce(sum(l.debit - l.credit), 0)::text AS bal
            FROM accounts a LEFT JOIN journal_lines l ON l."accountId" = a.id
            WHERE NOT a."isGroup" AND (a.code = '1110' OR a.code LIKE '112%' OR a.code = '1230' OR a.code = '5990')
            GROUP BY 1, 2, 3 ORDER BY 2`,
        prisma.$queryRaw<{ kind: string; amt: string }[]>`
            SELECT CASE WHEN a.type = 'EXPENSE' THEN 'expenses' ELSE 'development' END AS kind,
                   coalesce(sum(l.debit - l.credit), 0)::text AS amt
            FROM journal_lines l
            JOIN accounts a ON a.id = l."accountId"
            JOIN journal_entries e ON e.id = l."entryId"
            WHERE e.date >= ${monthStart} AND e.date < ${nextMonth}
              AND ((a.type = 'EXPENSE' AND a.code <> '5100') OR a.code LIKE '132%')
            GROUP BY 1`,
        prisma.$queryRaw<{ id: string; code: string; name: string; amt: string }[]>`
            SELECT a.id, a.code, a.name, sum(l.debit - l.credit)::text AS amt
            FROM journal_lines l JOIN accounts a ON a.id = l."accountId"
            WHERE (a.type = 'EXPENSE' AND a.code <> '5100') OR a.code LIKE '132%'
            GROUP BY 1, 2, 3 HAVING sum(l.debit - l.credit) <> 0
            ORDER BY sum(l.debit - l.credit) DESC LIMIT 5`,
        prisma.$queryRaw<{ id: string; code: string; name: string; amt: string }[]>`
            SELECT a.id, a.code, a.name, sum(l.debit - l.credit)::text AS amt
            FROM journal_lines l
            JOIN accounts a ON a.id = l."accountId"
            JOIN journal_entries e ON e.id = l."entryId"
            WHERE e.date >= ${monthStart} AND e.date < ${nextMonth}
              AND ((a.type = 'EXPENSE' AND a.code <> '5100') OR a.code LIKE '132%')
            GROUP BY 1, 2, 3 HAVING sum(l.debit - l.credit) > 0
            ORDER BY sum(l.debit - l.credit) DESC LIMIT 5`,
    ]);
    const acct = (b: (typeof balances)[number]) => ({ id: b.id, code: b.code, name: b.name, balance: b.bal });
    const cash = balances.find((b) => b.code === '1110');
    const banks = balances.filter((b) => b.code.startsWith('112'));
    const cheques = balances.find((b) => b.code === '1230');
    const unclassified = balances.find((b) => b.code === '5990');
    const head = (h: (typeof heads)[number]) => ({ id: h.id, code: h.code, name: h.name, amount: h.amt });
    const spent = (kind: string) => month.find((m) => m.kind === kind)?.amt ?? '0';
    return {
        cash: cash ? acct(cash) : null,
        banks: banks.map(acct),
        chequesInHand: cheques ? acct(cheques) : null,
        unclassified: unclassified ? acct(unclassified) : null,
        spentThisMonth: { expenses: spent('expenses'), development: spent('development') },
        topHeads: heads.map(head),
        topHeadsThisMonth: monthHeads.map(head),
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

/* ------------------------------ financial statements ------------------------------ */

type StatementAccount = { id: string; code: string; name: string; parentId: string | null; isGroup: boolean; type: AccountType };

/**
 * One section of a statement (e.g. Revenue): every account of these types
 * with a non-zero amount, in code order, indented under its groups.
 * `sign` turns debit − credit into the section's natural direction.
 */
function section(accounts: StatementAccount[], totals: Map<string, Decimal>, types: AccountType[], sign: 1 | -1) {
    const inSection = accounts.filter((a) => types.includes(a.type));
    const byId = new Map(inSection.map((a) => [a.id, a]));
    const depth = (a: StatementAccount): number => (a.parentId && byId.has(a.parentId) ? depth(byId.get(a.parentId)!) + 1 : 0);
    const amount = (a: StatementAccount) => (totals.get(a.id) ?? ZERO).times(sign);

    const roots = inSection.filter((a) => !a.parentId || !byId.has(a.parentId));
    const rows = inSection
        .filter((a) => !amount(a).isZero())
        .map((a) => ({ id: a.id, code: a.code, name: a.name, isGroup: a.isGroup, depth: depth(a), amount: amount(a) }));
    return { rows, total: roots.reduce((sum, r) => sum.plus(amount(r)), ZERO) };
}

async function statementAccounts() {
    return prisma.account.findMany({
        select: { id: true, code: true, name: true, parentId: true, isGroup: true, type: true },
        orderBy: { code: 'asc' },
    });
}

/** Profit & loss for a date range: revenue − expenses. */
export async function getIncomeStatement(range: { from?: Date; to?: Date }) {
    const [accounts, nets] = await Promise.all([statementAccounts(), netByAccount(range)]);
    const totals = rollUp(accounts, nets);
    const revenue = section(accounts, totals, ['REVENUE'], -1);
    const expenses = section(accounts, totals, ['EXPENSE'], 1);
    return { from: range.from ?? null, to: range.to ?? null, revenue, expenses, netProfit: revenue.total.minus(expenses.total) };
}

/**
 * Balance sheet as of a date. There are no year-end closing entries yet, so
 * all profit to date is shown as its own equity line ("Profit to date").
 */
export async function getBalanceSheet(asOf?: Date) {
    const [accounts, nets] = await Promise.all([statementAccounts(), netByAccount({ to: asOf })]);
    const totals = rollUp(accounts, nets);
    const assets = section(accounts, totals, ['ASSET'], 1);
    const liabilities = section(accounts, totals, ['LIABILITY'], -1);
    const equity = section(accounts, totals, ['EQUITY'], -1);
    const profitToDate = section(accounts, totals, ['REVENUE'], -1).total.minus(section(accounts, totals, ['EXPENSE'], 1).total);
    const totalEquity = equity.total.plus(profitToDate);
    const totalLiabilitiesAndEquity = liabilities.total.plus(totalEquity);
    return {
        asOf: asOf ?? null,
        assets,
        liabilities,
        equity: { ...equity, profitToDate, total: totalEquity },
        totalLiabilitiesAndEquity,
        isBalanced: assets.total.equals(totalLiabilitiesAndEquity),
    };
}
