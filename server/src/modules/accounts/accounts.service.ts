import type { Account, BalanceSide } from '../../generated/prisma/client.js';
import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO } from '../../lib/money.js';
import { notFound, unprocessable } from '../../lib/errors.js';
import { NORMAL_BALANCE } from '../../db/chartOfAccounts.js';

export type AccountNode = Account & { children: AccountNode[] };

/** Positive = the account's normal side (debit for assets/expenses, credit for the rest). */
export const signedBalance = (side: BalanceSide, debit: Decimal, credit: Decimal) =>
    side === 'DEBIT' ? debit.minus(credit) : credit.minus(debit);

export async function listAccounts(opts: { includeInactive: boolean }) {
    return prisma.account.findMany({
        where: opts.includeInactive ? {} : { isActive: true },
        orderBy: { code: 'asc' },
    });
}

export function buildTree(accounts: Account[]): AccountNode[] {
    const nodes = new Map<string, AccountNode>(accounts.map((a) => [a.id, { ...a, children: [] }]));
    const roots: AccountNode[] = [];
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
        include: { entry: { select: { id: true, entryNo: true, date: true, description: true, reference: true, sourceType: true } } },
        orderBy: [{ entry: { date: 'asc' } }, { entry: { entryNo: 'asc' } }, { lineNo: 'asc' }],
    });

    let running = opening;
    const rows = lines.map((l) => {
        running = running.plus(signedBalance(account.normalBalance, l.debit, l.credit));
        return {
            entryId: l.entry.id,
            entryNo: l.entry.entryNo,
            date: l.entry.date,
            description: l.memo ?? l.entry.description,
            reference: l.entry.reference,
            sourceType: l.entry.sourceType,
            debit: l.debit,
            credit: l.credit,
            balance: running,
        };
    });

    return { account, openingBalance: opening, closingBalance: running, rows };
}
