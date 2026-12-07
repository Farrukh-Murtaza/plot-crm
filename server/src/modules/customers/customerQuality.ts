/**
 * Customer data quality: placeholders left by the audit import, possible
 * duplicates, and merging two records of the same person.
 */
import { prisma } from '../../lib/prisma.js';
import { Decimal } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { postJournalEntry } from '../journal/journal.service.js';
import type { Prisma } from '../../generated/prisma/client.js';

/** What the import wrote when the source had no value. */
export const PLACEHOLDER = {
    cnicPrefix: '00000-',
    phone: '0000-0000000',
    text: 'Not recorded',
} as const;

const isPlaceholderCnic = (v: string) => v.startsWith(PLACEHOLDER.cnicPrefix) || v.startsWith('MERGED-');
const isBlank = (v: string | null | undefined) => !v || !v.trim() || v === PLACEHOLDER.text || v === PLACEHOLDER.phone;

export const MISSING_DETAILS_WHERE: Prisma.PersonWhereInput = {
    OR: [
        { cnic: { startsWith: PLACEHOLDER.cnicPrefix } },
        { phone: PLACEHOLDER.phone },
        { address: PLACEHOLDER.text },
        { fatherHusbandName: PLACEHOLDER.text },
    ],
};

/** Which important fields are still placeholders, e.g. ["CNIC", "phone"]. */
export function missingFields(p: { cnic: string; phone: string; address: string; fatherHusbandName: string }) {
    const out: string[] = [];
    if (isPlaceholderCnic(p.cnic)) out.push('CNIC');
    if (isBlank(p.phone)) out.push('phone');
    if (isBlank(p.address)) out.push('address');
    if (isBlank(p.fatherHusbandName)) out.push('father/husband');
    return out;
}

const normName = (s: string) =>
    s.toLowerCase()
        .replace(/\b(mr|mrs|ms|miss|dr|ch|chaudhry|choudhary|rana|malik|hafiz|haji|sheikh|syed|mian)\b\.?/g, ' ')
        .replace(/\bmuhammad\b|\bmuhammed\b|\bmohammad\b|\bmohd\b|\bm\b\.?/g, 'm')
        .replace(/[^a-z]/g, '');

/** People who are probably the same: same real phone number, or the same name once titles and spelling are evened out. */
export async function findDuplicates() {
    const people = await prisma.person.findMany({
        where: { mergedIntoId: null },
        select: {
            id: true, title: true, name: true, cnic: true, phone: true, fatherHusbandName: true, address: true, createdAt: true,
            ownerships: { where: { endedAt: null }, select: { property: { select: { id: true, number: true, block: true } } } },
            _count: { select: { payments: true } },
        },
    });
    const groups = new Map<string, { reason: string; ids: Set<string> }>();
    const add = (key: string, reason: string, id: string) => {
        const g = groups.get(key) ?? { reason, ids: new Set<string>() };
        g.ids.add(id);
        groups.set(key, g);
    };
    for (const p of people) {
        const digits = p.phone.replace(/\D/g, '');
        if (!isBlank(p.phone) && digits.length >= 10) add(`phone:${digits.slice(-10)}`, `Same phone ${p.phone}`, p.id);
        const n = normName(p.name);
        if (n.length >= 4) add(`name:${n}`, `Same name`, p.id);
    }
    const byId = new Map(people.map((p) => [p.id, p]));
    const seen = new Set<string>();
    const result: { reason: string; people: ReturnType<typeof shape>[] }[] = [];
    const shape = (p: (typeof people)[number]) => ({
        id: p.id, title: p.title, name: p.name, cnic: p.cnic, phone: p.phone, fatherHusbandName: p.fatherHusbandName, address: p.address,
        createdAt: p.createdAt, plots: p.ownerships.map((o) => o.property), payments: p._count.payments, missing: missingFields(p),
    });
    for (const g of groups.values()) {
        if (g.ids.size < 2) continue;
        const key = [...g.ids].sort().join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({ reason: g.reason, people: [...g.ids].map((id) => shape(byId.get(id)!)) });
    }
    return result;
}

const FILLABLE = ['fatherHusbandName', 'email', 'address', 'phone', 'whatsapp', 'occupation', 'customOccupation'] as const;

/**
 * Folds `fromId` into `keepId`. Plots, payments, nominee links, transfers,
 * cancellations and dues move to the kept record; the kept record's
 * placeholder details are filled from the other one. The ledger can't be
 * edited, so each balance the duplicate holds (per account, plot and
 * project) is moved by one MERGE voucher. The duplicate stays on file,
 * hidden, pointing at the kept record.
 */
export async function mergeCustomers(keepId: string, fromId: string, userId: string) {
    if (keepId === fromId) throw unprocessable('Choose two different customers');
    return prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT 1 FROM "people" WHERE "id" IN (${keepId}, ${fromId}) FOR UPDATE`;
        const [keep, from] = await Promise.all([
            tx.person.findUnique({ where: { id: keepId }, include: { user: { select: { id: true } } } }),
            tx.person.findUnique({ where: { id: fromId }, include: { user: { select: { id: true } } } }),
        ]);
        if (!keep || !from) throw notFound('Customer');
        if (keep.mergedIntoId || from.mergedIntoId) throw conflict('One of these customers has already been merged');
        if (keep.user && from.user) throw conflict('Both customers have a portal login. Remove one of the logins first.');

        // Ledger: move every non-zero balance of the duplicate to the kept record.
        const sums = await tx.journalLine.groupBy({
            by: ['accountId', 'propertyId', 'projectId'],
            where: { personId: from.id },
            _sum: { debit: true, credit: true },
        });
        const lines: Parameters<typeof postJournalEntry>[1]['lines'] = [];
        for (const s of sums) {
            const net = new Decimal(s._sum.debit ?? 0).minus(s._sum.credit ?? 0);
            if (net.isZero()) continue;
            const amount = net.abs().toFixed(2);
            const dims = { accountId: s.accountId, propertyId: s.propertyId, projectId: s.projectId };
            lines.push(
                net.gt(0) ? { ...dims, credit: amount, personId: from.id, memo: `From ${from.name}` } : { ...dims, debit: amount, personId: from.id, memo: `From ${from.name}` },
                net.gt(0) ? { ...dims, debit: amount, personId: keep.id, memo: `To ${keep.name}` } : { ...dims, credit: amount, personId: keep.id, memo: `To ${keep.name}` },
            );
        }
        if (lines.length) {
            await postJournalEntry(tx, {
                date: new Date(new Date().toISOString().slice(0, 10)),
                description: `Customer records merged: ${from.name} into ${keep.name}`,
                sourceType: 'MERGE',
                sourceId: from.id,
                createdBy: userId,
                lines,
            });
        }

        const move = { personId: from.id };
        await tx.propertyOwnership.updateMany({ where: move, data: { personId: keep.id } });
        await tx.payment.updateMany({ where: move, data: { personId: keep.id } });
        await tx.propertyCancellation.updateMany({ where: move, data: { personId: keep.id } });
        await tx.duesCharge.updateMany({ where: move, data: { personId: keep.id } });
        await tx.propertyTransfer.updateMany({ where: { fromPersonId: from.id }, data: { fromPersonId: keep.id } });
        await tx.propertyTransfer.updateMany({ where: { toPersonId: from.id }, data: { toPersonId: keep.id } });
        await tx.propertyNominee.updateMany({ where: { ownerPersonId: from.id }, data: { ownerPersonId: keep.id } });
        await tx.propertyNominee.updateMany({ where: { nomineePersonId: from.id }, data: { nomineePersonId: keep.id } });
        // Someone can't be their own nominee.
        await tx.$executeRaw`DELETE FROM "property_nominees" WHERE "ownerPersonId" = ${keep.id} AND "nomineePersonId" = ${keep.id}`;

        // Fill the kept record's gaps from the duplicate.
        const fill: Partial<Record<(typeof FILLABLE)[number], string>> = {};
        for (const f of FILLABLE) {
            const v = from[f];
            if (isBlank(keep[f]) && v && !isBlank(v)) fill[f] = v;
        }
        const takeCnic = isPlaceholderCnic(keep.cnic) && !isPlaceholderCnic(from.cnic);
        await tx.person.update({
            where: { id: from.id },
            data: { mergedIntoId: keep.id, status: 'inactive', ...(takeCnic && { cnic: `MERGED-${from.id}` }) },
        });
        if (from.user && !keep.user) await tx.user.update({ where: { id: from.user.id }, data: { personId: keep.id } });
        return tx.person.update({ where: { id: keep.id }, data: { ...fill, ...(takeCnic && { cnic: from.cnic }) } });
    });
}
