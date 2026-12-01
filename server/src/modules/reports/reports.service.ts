import { prisma } from '../../lib/prisma.js';
import { ZERO } from '../../lib/money.js';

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
