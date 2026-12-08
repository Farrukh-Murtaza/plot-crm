import type { Account, BalanceSide } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO } from '../../lib/money.js';
import { notFound, unprocessable } from '../../lib/errors.js';
import { NORMAL_BALANCE } from '../../db/chartOfAccounts.js';


/** Positive = the account's normal side (debit for assets/expenses, credit for the rest). */
export const signedBalance = (side: BalanceSide, debit: Decimal, credit: Decimal) =>
    side === 'DEBIT' ? debit.minus(credit) : credit.minus(debit);

export async function listAccounts(opts: { includeInactive: boolean }) {
    return prisma.account.findMany({
        where: opts.includeInactive ? {} : { isActive: true },
        orderBy: { code: 'asc' },
    });
}

/** Debit minus credit per posting account, for entries dated in the range (inclusive). */
export async function netByAccount(range: { from?: Date; to?: Date } = {}) {
    const sums = await prisma.journalLine.groupBy({
        by: ['accountId'],
        where: range.from || range.to ? { entry: { date: { gte: range.from, lte: range.to } } } : {},
        _sum: { debit: true, credit: true },
    });
    return new Map(sums.map((s) => [s.accountId, (s._sum.debit ?? ZERO).minus(s._sum.credit ?? ZERO)]));
}

/**
 * Adds each account's net (debit − credit) into all its parents. Rolling up
 * the raw net, not the signed balance, keeps contra accounts right: e.g.
 * Accumulated Depreciation (credit) reduces the Fixed Assets group.
 */
export function rollUp(accounts: Pick<Account, 'id' | 'parentId'>[], nets: Map<string, Decimal>) {
    const parentOf = new Map(accounts.map((a) => [a.id, a.parentId]));
    const total = new Map<string, Decimal>(accounts.map((a) => [a.id, ZERO]));
    for (const [id, net] of nets) {
        for (let at: string | null | undefined = id; at; at = parentOf.get(at)) {
            if (total.has(at)) total.set(at, total.get(at)!.plus(net));
        }
    }
    return total;
}

/** Chart of accounts with each account's balance on its normal side (groups include their sub-accounts). */
export async function listAccountsWithBalances(opts: { includeInactive: boolean; asOf?: Date }) {
    const [accounts, nets] = await Promise.all([listAccounts(opts), netByAccount({ to: opts.asOf })]);
    const totals = rollUp(accounts, nets);
    return accounts.map((a) => {
        const net = totals.get(a.id) ?? ZERO;
        return { ...a, balance: a.normalBalance === 'DEBIT' ? net : net.negated() };
    });
}

export function buildTree<T extends Account>(accounts: T[]): (T & { children: unknown[] })[] {
    type Node = T & { children: Node[] };
    const nodes = new Map<string, Node>(accounts.map((a) => [a.id, { ...a, children: [] }]));
    const roots: Node[] = [];
    for (const node of nodes.values()) {
        const parent = node.parentId ? nodes.get(node.parentId) : undefined;
        (parent ? parent.children : roots).push(node);
    }
    return roots;
}

export async function createAccount(input: {
    code: string;
    name: string;
    parentId: string;
    isGroup: boolean;
    normalBalance?: BalanceSide;
    description?: string;
}) {
    const parent = await prisma.account.findUnique({ where: { id: input.parentId } });
    if (!parent) throw notFound('Parent account');
    if (!parent.isGroup) {
        throw unprocessable(`${parent.code} ${parent.name} is a posting account; new accounts must go under a group account`);
    }

    // Accounts inherit their type from the parent: you can't put an expense under Assets.
    return prisma.account.create({
        data: {
            code: input.code,
            name: input.name,
            type: parent.type,
            normalBalance: input.normalBalance ?? NORMAL_BALANCE[parent.type],
            isGroup: input.isGroup,
            description: input.description,
            parentId: parent.id,
        },
    });
}

export async function updateAccount(id: string, input: { name?: string; description?: string | null; isActive?: boolean }) {
    const account = await prisma.account.findUnique({ where: { id } });
    if (!account) throw notFound('Account');
    if (input.isActive === false && account.isSystem) {
        throw unprocessable(`${account.code} ${account.name} is used by automatic posting and can't be deactivated`);
    }
    return prisma.account.update({ where: { id }, data: input });
}

/** General ledger for one posting account, with opening balance and running balance. */
export async function getAccountLedger(id: string, range: { from?: Date; to?: Date }) {
    const account = await prisma.account.findUnique({ where: { id } });
    if (!account) throw notFound('Account');
    if (account.isGroup) throw unprocessable('Ledgers are shown for posting accounts; this is a group account');

    let opening = ZERO;
    if (range.from) {
        const before = await prisma.journalLine.aggregate({
            where: { accountId: id, entry: { date: { lt: range.from } } },
            _sum: { debit: true, credit: true },
        });
        opening = signedBalance(account.normalBalance, before._sum.debit ?? ZERO, before._sum.credit ?? ZERO);
    }

    const lines = await prisma.journalLine.findMany({
        where: { accountId: id, entry: { date: { gte: range.from, lte: range.to } } },
        include: {
            entry: { select: { id: true, entryNo: true, date: true, description: true, reference: true, sourceType: true, checkedAt: true } },
            vendor: { select: { id: true, name: true } },
            project: { select: { id: true, name: true } },
        },
        orderBy: [{ entry: { date: 'asc' } }, { entry: { entryNo: 'asc' } }, { lineNo: 'asc' }],
    });

    let running = opening;
    const rows = lines.map((l) => {
        running = running.plus(signedBalance(account.normalBalance, l.debit, l.credit));
        return {
            lineId: l.id,
            entryId: l.entry.id,
            entryNo: l.entry.entryNo,
            date: l.entry.date,
            description: l.entry.description,
            memo: l.memo,
            reference: l.entry.reference,
            sourceType: l.entry.sourceType,
            checkedAt: l.entry.checkedAt,
            vendor: l.vendor,
            project: l.project,
            debit: l.debit,
            credit: l.credit,
            balance: running,
        };
    });

    return { account, openingBalance: opening, closingBalance: running, rows };
}
