import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { idParam } from '../../lib/params.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { duesByPlot, previewRun, runBilling, undoRun } from './dues.service.js';

const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month as YYYY-MM');

export const duesRouter = Router();
duesRouter.use(authenticate);

duesRouter.get('/preview', requirePermission('payments:read'), async (req, res) => {
    res.json(await previewRun(period.parse(req.query.period)));
});

duesRouter.get('/runs', requirePermission('payments:read'), async (_req, res) => {
    res.json(await prisma.duesRun.findMany({
        orderBy: { period: 'desc' },
        include: { createdBy: { select: { name: true } }, journalEntry: { select: { id: true, entryNo: true } } },
    }));
});

duesRouter.post('/runs', requirePermission('billing:write'), async (req, res) => {
    const body = z.object({ period }).parse(req.body);
    res.status(201).json(await runBilling(body.period, currentUser(req).id));
});

duesRouter.post('/runs/:id/undo', requirePermission('billing:write'), async (req, res) => {
    await undoRun(idParam(req), currentUser(req).id, new Date(new Date().toISOString().slice(0, 10)));
    res.status(204).end();
});

/** Plots that owe dues (or all plots with dues history: ?all=true), with owner, largest first. */
duesRouter.get('/outstanding', requirePermission('payments:read'), async (req, res) => {
    const all = z.stringbool().default(false).parse(req.query.all ?? 'false');
    const rows = (await duesByPlot()).filter((r) => all || r.balance.gt(0));
    const plots = await prisma.property.findMany({
        where: { id: { in: rows.map((r) => r.propertyId) } },
        select: {
            id: true, number: true, block: true, size: true,
            ownerships: { where: { endedAt: null }, take: 1, select: { person: { select: { id: true, name: true, phone: true } } } },
        },
    });
    const plotById = new Map(plots.map((p) => [p.id, p]));
    res.json(rows
        .map(({ months: _m, ...r }) => {
            const p = plotById.get(r.propertyId)!;
            return { ...r, property: { id: p.id, number: p.number, block: p.block, size: p.size }, owner: p.ownerships[0]?.person ?? null };
        })
        .sort((a, b) => b.balance.comparedTo(a.balance)));
});

duesRouter.get('/plots/:id', requirePermission('payments:read'), async (req, res) => {
    const [row] = await duesByPlot([idParam(req)]);
    res.json(row ?? { propertyId: idParam(req), billed: '0', paid: '0', balance: '0', unpaidMonths: 0, oldestUnpaid: null, months: [] });
});
