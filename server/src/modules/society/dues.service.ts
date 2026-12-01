import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { postJournalEntry, reverseJournalEntry } from '../journal/journal.service.js';
import { duesRunEntry } from '../posting/postingRules.js';

const plotLabel = (p: { block: string; number: string }) => (p.block ? `${p.block}-${p.number}` : p.number);

/** "2026-12" → 1 Dec 2026 (UTC, like DATE columns). */
const periodStart = (period: string) => new Date(`${period}-01T00:00:00.000Z`);

async function duesSettings() {
    const s = await prisma.settings.findUnique({ where: { id: 1 } });
    return { rate: s?.duesRatePerMarla ?? ZERO, dueDay: s?.duesDueDay ?? 10 };
}

/** Every plot with a current owner, and what it would be billed. */
async function billablePlots(rate: Decimal) {
    const ownerships = await prisma.propertyOwnership.findMany({
        where: { endedAt: null },
        include: { property: { select: { id: true, number: true, block: true, size: true, projectId: true } } },
    });
    return ownerships
        .map((o) => ({
            propertyId: o.propertyId,
            personId: o.personId,
            projectId: o.property.projectId,
            plotLabel: plotLabel(o.property),
            size: o.property.size,
            // Whole rupees, like the rest of the plot money.
            amount: new Decimal(o.property.size || 0).times(rate).toDecimalPlaces(0),
        }))
        .filter((p) => p.amount.gt(0));
}

export async function previewRun(period: string) {
    const { rate, dueDay } = await duesSettings();
    const plots = await billablePlots(rate);
    const existing = await prisma.duesRun.findUnique({ where: { period } });
    const dueDate = new Date(periodStart(period));
    dueDate.setUTCDate(dueDay);
    return {
        period,
        ratePerMarla: rate,
        dueDate,
        alreadyBilled: !!existing,
        plotCount: plots.length,
        total: plots.reduce((s, p) => s.plus(p.amount), ZERO),
    };
}

/** Bills one month to every owned plot and posts it: Dr Member Dues Receivable per plot, Cr Maintenance Charges. */
export async function runBilling(period: string, userId: string) {
    const { rate, dueDay } = await duesSettings();
    if (rate.lte(0)) throw unprocessable('Set the monthly dues rate per marla in Settings first');
    const plots = await billablePlots(rate);
    if (!plots.length) throw unprocessable('No plots with an owner to bill');
    const date = periodStart(period);
    const dueDate = new Date(date);
    dueDate.setUTCDate(dueDay);
    const total = plots.reduce((s, p) => s.plus(p.amount), ZERO);

    return prisma.$transaction(async (tx) => {
        if (await tx.duesRun.findUnique({ where: { period } })) throw conflict(`Dues for ${period} have already been billed`);
        const run = await tx.duesRun.create({
            data: { period, dueDate, ratePerMarla: rate, plotCount: plots.length, total, createdById: userId },
        });
        await tx.duesCharge.createMany({
            data: plots.map((p) => ({ runId: run.id, propertyId: p.propertyId, personId: p.personId, period, dueDate, amount: p.amount })),
        });
        const entry = await postJournalEntry(tx, {
            ...duesRunEntry({
                runId: run.id, date, period, total: total.toFixed(2),
                charges: plots.map((p) => ({ ...p, amount: p.amount.toFixed(2) })),
            }),
            createdBy: userId,
        });
        return tx.duesRun.update({ where: { id: run.id }, data: { journalEntryId: entry.id } });
    }, { timeout: 30_000 });
}

/**
 * Takes back a run billed by mistake (wrong rate, wrong month): reverses its
 * entry and deletes its charges. Only the latest run, and only while no
 * dues have been collected since it was billed.
 */
export async function undoRun(runId: string, userId: string, today: Date) {
    return prisma.$transaction(async (tx) => {
        const run = await tx.duesRun.findUnique({ where: { id: runId } });
        if (!run) throw notFound('Billing run');
        const latest = await tx.duesRun.findFirst({ orderBy: { period: 'desc' } });
        if (latest?.id !== run.id) throw conflict('Only the most recent month can be undone');
        const collected = await tx.payment.count({ where: { type: 'maintenance', createdAt: { gte: run.createdAt } } });
        if (collected) throw conflict('Dues have been received since this month was billed, so it can no longer be undone');
        if (run.journalEntryId) {
            await reverseJournalEntry(tx, run.journalEntryId, {
                // A reversal can't be dated before the entry it reverses.
                date: today < periodStart(run.period) ? periodStart(run.period) : today,
                reason: `Dues for ${run.period} billed by mistake`,
                createdBy: userId,
                allowAutomatic: true,
            });
        }
        await tx.duesCharge.deleteMany({ where: { runId: run.id } });
        await tx.duesRun.delete({ where: { id: run.id } });
    });
}

/**
 * Charges and dues payments per plot, with each month marked paid / partly
 * paid / unpaid. Payments settle the oldest month first.
 */
export async function duesByPlot(propertyIds?: string[]) {
    const where = propertyIds ? { propertyId: { in: propertyIds } } : {};
    const [charges, payments] = await Promise.all([
        prisma.duesCharge.findMany({ where, orderBy: { period: 'asc' } }),
        prisma.payment.groupBy({ by: ['propertyId'], where: { ...where, type: 'maintenance', status: 'paid' }, _sum: { amount: true } }),
    ]);
    const paidBy = new Map(payments.map((p) => [p.propertyId, p._sum.amount ?? ZERO]));
    const byPlot = new Map<string, typeof charges>();
    for (const c of charges) byPlot.set(c.propertyId, [...(byPlot.get(c.propertyId) ?? []), c]);

    const ids = new Set([...byPlot.keys(), ...paidBy.keys()]);
    return [...ids].map((propertyId) => {
        let left = paidBy.get(propertyId) ?? ZERO;
        const months = (byPlot.get(propertyId) ?? []).map((c) => {
            const paid = Decimal.min(left, c.amount);
            left = left.minus(paid);
            return {
                id: c.id, period: c.period, dueDate: c.dueDate, amount: c.amount, paid,
                status: paid.gte(c.amount) ? 'paid' : paid.gt(0) ? 'partial' : 'unpaid',
            };
        });
        const billed = months.reduce((s, m) => s.plus(m.amount), ZERO);
        const totalPaid = paidBy.get(propertyId) ?? ZERO;
        const unpaid = months.filter((m) => m.status !== 'paid');
        return {
            propertyId,
            billed,
            paid: totalPaid,
            /** Negative = paid in advance. */
            balance: billed.minus(totalPaid),
            unpaidMonths: unpaid.length,
            oldestUnpaid: unpaid[0]?.period ?? null,
            months,
        };
    });
}
