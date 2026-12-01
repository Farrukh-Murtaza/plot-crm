import type { JournalSource, Prisma } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { Decimal, ZERO, toDateString } from '../../lib/money.js';
import { notFound, unprocessable, conflict } from '../../lib/errors.js';

/* -------------------------------------------------------------------------- */
/*                                   TYPES                                    */
/* -------------------------------------------------------------------------- */

export interface JournalLineInput {
    /** Give either accountId or accountCode (posting rules use codes, e.g. "1110"). */
    accountId?: string;
    accountCode?: string;
    debit?: Decimal | string | number;
    credit?: Decimal | string | number;
    memo?: string | null;
    personId?: string | null;
    propertyId?: string | null;
    projectId?: string | null;
}

export interface JournalEntryInput {
    date: Date;
    description: string;
    reference?: string | null;
    sourceType: JournalSource;
    sourceId?: string | null;
    createdBy?: string | null;
    /** Set only by reverseJournalEntry. */
    reversalOfId?: string;
    lines: JournalLineInput[];
}

const entryInclude = {
    lines: {
        orderBy: { lineNo: 'asc' },
        include: {
            account: { select: { id: true, code: true, name: true } },
            person: { select: { id: true, name: true } },
            property: { select: { id: true, number: true, block: true } },
        },
    },
    reversalOf: { select: { id: true, entryNo: true } },
    reversedBy: { select: { id: true, entryNo: true } },
} as const;

/** Entries store the poster's user id; show their name. */
async function withCreatorNames<T extends { createdBy: string | null }>(entries: T[]) {
    const ids = [...new Set(entries.flatMap((e) => (e.createdBy ? [e.createdBy] : [])))];
    const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
    const names = new Map(users.map((u) => [u.id, u.name]));
    return entries.map((e) => ({ ...e, createdByName: e.createdBy ? (names.get(e.createdBy) ?? null) : null }));
}

/** Only vouchers entered by hand can be reversed here; automatic ones are corrected through their own screen. */
export const REVERSIBLE_SOURCES: JournalSource[] = ['MANUAL', 'OPENING'];

export const formatEntryNo = (n: number) => `JV-${String(n).padStart(6, '0')}`;

/* -------------------------------------------------------------------------- */
/*                                  POSTING                                   */
/* -------------------------------------------------------------------------- */

/**
 * The ONLY way money enters the ledger. Must be called inside a transaction
 * so the entry is saved together with whatever business record caused it
 * (payment, bill, transfer…).
 *
 * Validates: ≥2 lines, each line one-sided and positive with ≤2 decimals,
 * debits = credits, accounts exist / are leaf / are active, period is open.
 * (The database re-checks balance and one-sidedness as a safety net.)
 */
export async function postJournalEntry(tx: Tx, input: JournalEntryInput) {
    if (input.lines.length < 2) {
        throw unprocessable('A journal entry needs at least two lines');
    }

    // ---- amounts -----------------------------------------------------------
    let totalDebit = ZERO;
    let totalCredit = ZERO;

    const amounts = input.lines.map((line, i) => {
        const debit = new Decimal(line.debit ?? 0);
        const credit = new Decimal(line.credit ?? 0);
        const where = `Line ${i + 1}`;

        if (debit.lt(0) || credit.lt(0)) throw unprocessable(`${where}: amounts can't be negative`);
        if (debit.decimalPlaces() > 2 || credit.decimalPlaces() > 2) throw unprocessable(`${where}: at most 2 decimal places`);
        if (debit.isZero() === credit.isZero()) throw unprocessable(`${where}: enter either a debit or a credit`);

        totalDebit = totalDebit.plus(debit);
        totalCredit = totalCredit.plus(credit);
        return { debit, credit };
    });

    if (!totalDebit.equals(totalCredit)) {
        throw unprocessable('Entry is not balanced', {
            totalDebit: totalDebit.toFixed(2),
            totalCredit: totalCredit.toFixed(2),
            difference: totalDebit.minus(totalCredit).toFixed(2),
        });
    }

    // ---- accounts ----------------------------------------------------------
    const ids = input.lines.flatMap((l) => (l.accountId ? [l.accountId] : []));
    const codes = input.lines.flatMap((l) => (!l.accountId && l.accountCode ? [l.accountCode] : []));

    const accounts = await tx.account.findMany({
        where: { OR: [{ id: { in: ids } }, { code: { in: codes } }] },
    });
    const byId = new Map(accounts.map((a) => [a.id, a]));
    const byCode = new Map(accounts.map((a) => [a.code, a]));

    const resolved = input.lines.map((line, i) => {
        const account = line.accountId ? byId.get(line.accountId) : line.accountCode ? byCode.get(line.accountCode) : undefined;
        const ref = line.accountId ?? line.accountCode ?? '(none)';
        if (!account) throw unprocessable(`Line ${i + 1}: account ${ref} not found`);
        if (account.isGroup) throw unprocessable(`Line ${i + 1}: ${account.code} ${account.name} is a group account; post to one of its sub-accounts`);
        if (!account.isActive) throw unprocessable(`Line ${i + 1}: ${account.code} ${account.name} is inactive`);
        return account;
    });

    // ---- period ------------------------------------------------------------
    const closed = await tx.fiscalPeriod.findFirst({
        where: { status: 'CLOSED', startDate: { lte: input.date }, endDate: { gte: input.date } },
    });
    if (closed) {
        throw unprocessable(`The period "${closed.name}" is closed; ${toDateString(input.date)} can't be posted to`);
    }

    // ---- save --------------------------------------------------------------
    return tx.journalEntry.create({
        data: {
            date: input.date,
            description: input.description,
            reference: input.reference ?? null,
            sourceType: input.sourceType,
            sourceId: input.sourceId ?? null,
            createdBy: input.createdBy ?? null,
            reversalOfId: input.reversalOfId,
            lines: {
                create: input.lines.map((line, i) => ({
                    lineNo: i + 1,
                    accountId: resolved[i]!.id,
                    debit: amounts[i]!.debit,
                    credit: amounts[i]!.credit,
                    memo: line.memo ?? null,
                    personId: line.personId ?? null,
                    propertyId: line.propertyId ?? null,
                    projectId: line.projectId ?? null,
                })),
            },
        },
        include: entryInclude,
    });
}

/**
 * Corrects a posted entry by posting its mirror image (debits ↔ credits).
 * The original is marked REVERSED; both stay in the ledger for the audit trail.
 */
export async function reverseJournalEntry(
    tx: Tx,
    entryId: string,
    /** allowAutomatic: for the module that owns an automatic entry (e.g. undoing a dues run). */
    opts: { date: Date; reason: string; createdBy?: string | null; allowAutomatic?: boolean },
) {
    const original = await tx.journalEntry.findUnique({
        where: { id: entryId },
        include: { lines: { orderBy: { lineNo: 'asc' } } },
    });
    if (!original) throw notFound('Journal entry');
    if (original.status === 'REVERSED') throw conflict(`${formatEntryNo(original.entryNo)} has already been reversed`);
    if (original.sourceType === 'REVERSAL') throw conflict('A reversal entry cannot itself be reversed; post a new entry instead');
    if (!opts.allowAutomatic && !REVERSIBLE_SOURCES.includes(original.sourceType)) {
        throw conflict(`${formatEntryNo(original.entryNo)} was posted automatically (${original.sourceType.toLowerCase()}); correct it from the payment, sale or transfer it came from`);
    }
    if (opts.date < original.date) throw unprocessable('The reversal date cannot be before the original entry date');

    const reversal = await postJournalEntry(tx, {
        date: opts.date,
        description: `Reversal of ${formatEntryNo(original.entryNo)}: ${opts.reason}`,
        reference: original.reference,
        sourceType: 'REVERSAL',
        sourceId: original.id,
        createdBy: opts.createdBy,
        // unique: two concurrent reversals of the same entry can't both commit
        reversalOfId: original.id,
        lines: original.lines.map((l) => ({
            accountId: l.accountId,
            debit: l.credit,
            credit: l.debit,
            memo: l.memo,
            personId: l.personId,
            propertyId: l.propertyId,
            projectId: l.projectId,
        })),
    });

    await tx.journalEntry.update({ where: { id: original.id }, data: { status: 'REVERSED' } });

    return reversal;
}

/* -------------------------------------------------------------------------- */
/*                                  QUERIES                                   */
/* -------------------------------------------------------------------------- */

export async function getJournalEntry(id: string) {
    const entry = await prisma.journalEntry.findUnique({ where: { id }, include: entryInclude });
    if (!entry) throw notFound('Journal entry');
    return (await withCreatorNames([entry]))[0]!;
}

export async function listJournalEntries(q: {
    from?: Date;
    to?: Date;
    sourceType?: JournalSource;
    /** Voucher no. (JV-000012 or 12), description or reference. */
    q?: string;
    page: number;
    pageSize: number;
}) {
    const entryNo = q.q?.match(/^(?:JV-?)?0*(\d+)$/i)?.[1];
    const where: Prisma.JournalEntryWhereInput = {
        date: { gte: q.from, lte: q.to },
        sourceType: q.sourceType,
        ...(q.q && {
            OR: [
                ...(entryNo ? [{ entryNo: Number(entryNo) }] : []),
                { description: { contains: q.q, mode: 'insensitive' as const } },
                { reference: { contains: q.q, mode: 'insensitive' as const } },
            ],
        }),
    };
    const [total, items] = await prisma.$transaction([
        prisma.journalEntry.count({ where }),
        prisma.journalEntry.findMany({
            where,
            include: entryInclude,
            orderBy: [{ date: 'desc' }, { entryNo: 'desc' }],
            skip: (q.page - 1) * q.pageSize,
            take: q.pageSize,
        }),
    ]);
    return { total, page: q.page, pageSize: q.pageSize, items: await withCreatorNames(items) };
}
