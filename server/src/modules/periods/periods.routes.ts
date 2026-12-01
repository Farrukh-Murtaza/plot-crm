import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { idParam } from '../../lib/params.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';

const PeriodBody = z.object({
    name: z.string().trim().min(1).max(60),
    startDate: dateSchema,
    endDate: dateSchema,
});

/**
 * Fiscal periods. Nothing can be posted into a CLOSED period (checked in
 * postJournalEntry), so closing a month or year locks its figures.
 */
export const periodsRouter = Router();
periodsRouter.use(authenticate);

periodsRouter.get('/', requirePermission('accounts:read'), async (_req, res) => {
    res.json(await prisma.fiscalPeriod.findMany({ orderBy: { startDate: 'desc' } }));
});

periodsRouter.post('/', requirePermission('periods:manage'), async (req, res) => {
    const body = PeriodBody.parse(req.body);
    if (body.endDate < body.startDate) throw unprocessable('The end date is before the start date');
    const overlap = await prisma.fiscalPeriod.findFirst({
        where: { startDate: { lte: body.endDate }, endDate: { gte: body.startDate } },
    });
    if (overlap) throw conflict(`It overlaps "${overlap.name}"`);
    res.status(201).json(await prisma.fiscalPeriod.create({ data: body }));
});

periodsRouter.post('/:id/close', requirePermission('periods:manage'), async (req, res) => {
    const period = await prisma.fiscalPeriod.findUnique({ where: { id: idParam(req) } });
    if (!period) throw notFound('Period');
    if (period.status === 'CLOSED') throw conflict(`"${period.name}" is already closed`);
    res.json(await prisma.fiscalPeriod.update({ where: { id: period.id }, data: { status: 'CLOSED', closedAt: new Date() } }));
});

/** For corrections. Reopening unlocks the period's figures again. */
periodsRouter.post('/:id/reopen', requirePermission('periods:manage'), async (req, res) => {
    const period = await prisma.fiscalPeriod.findUnique({ where: { id: idParam(req) } });
    if (!period) throw notFound('Period');
    if (period.status === 'OPEN') throw conflict(`"${period.name}" is already open`);
    res.json(await prisma.fiscalPeriod.update({ where: { id: period.id }, data: { status: 'OPEN', closedAt: null } }));
});

periodsRouter.delete('/:id', requirePermission('periods:manage'), async (req, res) => {
    const period = await prisma.fiscalPeriod.findUnique({ where: { id: idParam(req) } });
    if (!period) throw notFound('Period');
    if (period.status === 'CLOSED') throw unprocessable('Reopen the period before deleting it');
    await prisma.fiscalPeriod.delete({ where: { id: period.id } });
    res.status(204).end();
});
