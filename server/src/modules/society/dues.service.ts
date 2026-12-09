import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { postJournalEntry, reverseJournalEntry } from '../journal/journal.service.js';
import { duesRunEntry } from '../posting/postingRules.js';
import { sendMail } from '../../lib/mailer.js';
import { logoForPdf } from '../website/branding.js';
import { duesBillsFileName, renderDuesBills, type BillCompany } from './duesBill.js';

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

/** One plot's bill for a billed month: the charge, earlier unpaid months, and what's payable now. */
export interface DuesBill {
    billNo: string;
    period: string;
    dueDate: Date;
    ratePerMarla: Decimal;
    charge: Decimal;
    /** Already paid toward this month (dues are settled oldest first). */
    paidOnCharge: Decimal;
    arrears: { period: string; amount: Decimal }[];
    /** Paid beyond everything billed so far. */
    advance: Decimal;
    total: Decimal;
    plot: { id: string; number: string; block: string; street: string; size: string; project: string | null };
    owner: { title: string; name: string; fatherHusband: string; fatherHusbandName: string; cnic: string; phone: string; email: string | null };
}

/** Bills for a run, in plot order; `propertyIds` limits it to those plots. Balances are as of today. */
export async function billsForRun(runId: string, propertyIds?: string[]): Promise<{ run: { id: string; period: string }; bills: DuesBill[] }> {
    const run = await prisma.duesRun.findUnique({ where: { id: runId } });
    if (!run) throw notFound('Billing run');
    const charges = await prisma.duesCharge.findMany({
        where: { runId, ...(propertyIds?.length && { propertyId: { in: propertyIds } }) },
        include: { property: { include: { project: { select: { name: true } } } }, person: true },
    });
    const positions = new Map((await duesByPlot(charges.map((c) => c.propertyId))).map((r) => [r.propertyId, r]));
    const bills = charges.map((c): DuesBill => {
        const pos = positions.get(c.propertyId);
        const upTo = (pos?.months ?? []).filter((m) => m.period <= run.period);
        const thisMonth = upTo.find((m) => m.period === run.period);
        const arrears = upTo
            .filter((m) => m.period < run.period && m.amount.gt(m.paid))
            .map((m) => ({ period: m.period, amount: m.amount.minus(m.paid) }));
        const total = upTo.reduce((s, m) => s.plus(m.amount.minus(m.paid)), ZERO);
        const p = c.property;
        return {
            billNo: `DB-${run.period}-${plotLabel(p)}`,
            period: run.period,
            dueDate: run.dueDate,
            ratePerMarla: run.ratePerMarla,
            charge: c.amount,
            paidOnCharge: thisMonth?.paid ?? ZERO,
            arrears,
            advance: pos && pos.balance.lt(0) ? pos.balance.negated() : ZERO,
            total,
            plot: { id: p.id, number: p.number, block: p.block, street: p.street, size: String(p.size), project: p.project?.name ?? null },
            owner: {
                title: c.person.title, name: c.person.name, fatherHusband: c.person.fatherHusband, fatherHusbandName: c.person.fatherHusbandName,
                cnic: c.person.cnic, phone: c.person.phone, email: c.person.email || null,
            },
        };
    });
    bills.sort((a, b) => a.plot.block.localeCompare(b.plot.block) || a.plot.number.localeCompare(b.plot.number, undefined, { numeric: true }));
    return { run: { id: run.id, period: run.period }, bills };
}

async function billCompany(): Promise<BillCompany> {
    const s = await prisma.settings.findUnique({ where: { id: 1 } });
    return {
        name: s?.companyName || 'Housing Society',
        address: s?.companyAddress ?? '',
        phone: s?.companyPhone ?? '',
        email: s?.companyEmail ?? '',
        note: s?.billNote ?? '',
    };
}

/** The bills of a run as one PDF (two to an A4 page). */
export async function duesBillsPdf(runId: string, propertyIds?: string[]) {
    const { run, bills } = await billsForRun(runId, propertyIds);
    const pdf = await renderDuesBills(bills, await billCompany(), await logoForPdf());
    return { pdf, fileName: duesBillsFileName(run.period, bills.length === 1 ? bills[0] : undefined) };
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * Emails each owner their own bill (owners without an email are listed so
 * their bills can be printed). Stops at the first email server error and
 * reports what was sent before it.
 */
export async function emailDuesBills(runId: string, propertyIds: string[] | undefined, sentBy: string) {
    const { run, bills } = await billsForRun(runId, propertyIds);
    const company = await billCompany();
    const logo = await logoForPdf();
    const month = `${MONTH_NAMES[Number(run.period.slice(5)) - 1]} ${run.period.slice(0, 4)}`;
    const who = (b: DuesBill) => ({ propertyId: b.plot.id, plot: plotLabel(b.plot), owner: b.owner.name });
    const sent: (ReturnType<typeof who> & { to: string })[] = [];
    const noEmail = bills.filter((b) => !b.owner.email).map(who);
    let failed: (ReturnType<typeof who> & { error: string }) | null = null;

    for (const b of bills.filter((x) => x.owner.email)) {
        const pdf = await renderDuesBills([b], company, logo);
        const payable = b.total.lt(0) ? 0 : Number(b.total);
        const text = [
            `Dear ${b.owner.title} ${b.owner.name},`,
            '',
            `Your maintenance dues bill for ${month} (Plot ${plotLabel(b.plot)}) is attached.`,
            payable ? `Amount payable: Rs ${payable.toLocaleString('en-US')}, due by ${b.dueDate.toISOString().slice(0, 10)}.` : 'This month is already covered by your payments.',
            ...(company.note ? ['', company.note] : []),
            '',
            'Regards,',
            company.name,
            ...([company.phone, company.email].filter(Boolean).length ? [[company.phone, company.email].filter(Boolean).join(' · ')] : []),
        ].join('\n');
        const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
        try {
            await sendMail({
                to: b.owner.email!,
                subject: `Dues bill ${month}, Plot ${plotLabel(b.plot)} - ${company.name}`,
                text,
                html: text.split('\n').map((line) => (line ? `<p style="margin:0 0 4px">${esc(line)}</p>` : '<br>')).join(''),
                replyTo: company.email || undefined,
                attachments: [{ filename: duesBillsFileName(run.period, b), content: pdf, contentType: 'application/pdf' }],
            });
        } catch (err) {
            failed = { ...who(b), error: err instanceof Error ? err.message : 'Email failed' };
            break;
        }
        await prisma.note.create({ data: { propertyId: b.plot.id, content: `${month} dues bill ${b.billNo} emailed to ${b.owner.email}.`, createdBy: sentBy } });
        sent.push({ ...who(b), to: b.owner.email! });
    }
    return { period: run.period, sent, noEmail, failed };
}
