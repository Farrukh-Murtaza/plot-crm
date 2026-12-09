import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { Decimal, ZERO, dateSchema, moneySchema } from '../../lib/money.js';
import { conflict, notFound, unprocessable } from '../../lib/errors.js';
import { idParam } from '../../lib/params.js';
import { authenticate, requireAnyPermission, requirePermission } from '../../middleware/auth.js';

const ProjectBody = z.object({
    name: z.string().trim().min(1).max(120),
    kind: z.enum(['PHASE', 'DEVELOPMENT_WORK']),
    status: z.enum(['PLANNED', 'ACTIVE', 'ON_HOLD', 'COMPLETED']).default('ACTIVE'),
    description: z.string().trim().max(2000).nullable().optional(),
    budget: moneySchema.nullable().optional(),
    startDate: dateSchema.nullable().optional(),
    endDate: dateSchema.nullable().optional(),
    parentId: z.string().min(1).nullable().optional(),
});

/** Spent = bills recorded against the project and its sub-projects; paid = what's been paid on them. */
async function spending() {
    const [bills, payments] = await Promise.all([
        prisma.bill.groupBy({ by: ['projectId'], where: { projectId: { not: null } }, _sum: { amount: true } }),
        prisma.billPayment.findMany({ where: { bill: { projectId: { not: null } } }, select: { amount: true, bill: { select: { projectId: true } } } }),
    ]);
    const spent = new Map(bills.map((b) => [b.projectId!, b._sum.amount ?? ZERO]));
    const paid = new Map<string, Decimal>();
    for (const p of payments) paid.set(p.bill.projectId!, (paid.get(p.bill.projectId!) ?? ZERO).plus(p.amount));
    return { spent, paid };
}

async function validateParent(parentId: string | null | undefined, selfId?: string) {
    if (!parentId) return;
    if (parentId === selfId) throw unprocessable('A project cannot be its own parent');
    const parent = await prisma.project.findUnique({ where: { id: parentId } });
    if (!parent) throw notFound('Parent project');
    if (parent.parentId) throw unprocessable('Projects go at most two levels deep: a phase and its works');
}

export const projectsRouter = Router();
projectsRouter.use(authenticate);

/** Every project with plot count, direct spending and totals including sub-projects. */
projectsRouter.get('/', requireAnyPermission('properties:read', 'expenses:write'), async (_req, res) => {
    const [projects, plots, { spent, paid }] = await Promise.all([
        prisma.project.findMany({ orderBy: [{ kind: 'asc' }, { name: 'asc' }] }),
        prisma.property.groupBy({ by: ['projectId'], where: { projectId: { not: null } }, _count: { _all: true } }),
        spending(),
    ]);
    const plotCount = new Map(plots.map((p) => [p.projectId!, p._count._all]));
    const withChildren = (id: string, m: Map<string, Decimal>) =>
        projects.filter((p) => p.id === id || p.parentId === id).reduce((s, p) => s.plus(m.get(p.id) ?? ZERO), ZERO);
    res.json(projects.map((p) => ({
        ...p,
        plotCount: plotCount.get(p.id) ?? 0,
        spent: withChildren(p.id, spent),
        paid: withChildren(p.id, paid),
    })));
});

projectsRouter.get('/:id', requirePermission('properties:read'), async (req, res) => {
    const project = await prisma.project.findUnique({
        where: { id: idParam(req) },
        include: { parent: { select: { id: true, name: true } }, children: { orderBy: { name: 'asc' } } },
    });
    if (!project) throw notFound('Project');
    const ids = [project.id, ...project.children.map((c) => c.id)];
    const [plots, bills] = await Promise.all([
        prisma.property.groupBy({ by: ['status'], where: { projectId: project.id }, _count: { _all: true } }),
        prisma.bill.findMany({
            where: { projectId: { in: ids } },
            include: { vendor: { select: { id: true, name: true } }, account: { select: { id: true, code: true, name: true } }, payments: { orderBy: { date: 'asc' } }, project: { select: { id: true, name: true } }, createdBy: { select: { name: true } } },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
            take: 200,
        }),
    ]);
    const { spent, paid } = await spending();
    res.json({
        ...project,
        plotsByStatus: Object.fromEntries(plots.map((p) => [p.status, p._count._all])),
        spent: ids.reduce((s, id) => s.plus(spent.get(id) ?? ZERO), ZERO),
        paid: ids.reduce((s, id) => s.plus(paid.get(id) ?? ZERO), ZERO),
        children: project.children.map((c) => ({ ...c, spent: spent.get(c.id) ?? ZERO, paid: paid.get(c.id) ?? ZERO })),
        bills: bills.map((b) => {
            const paidAmount = b.payments.reduce((s, p) => s.plus(p.amount), ZERO);
            const status = paidAmount.gte(b.amount) ? 'paid' : paidAmount.gt(0) ? 'partial' : 'unpaid';
            return { ...b, paidAmount, balance: b.amount.minus(paidAmount), status };
        }),
    });
});

projectsRouter.post('/', requirePermission('projects:write'), async (req, res) => {
    const body = ProjectBody.parse(req.body);
    await validateParent(body.parentId);
    if (body.startDate && body.endDate && body.endDate < body.startDate) throw unprocessable('The end date is before the start date');
    res.status(201).json(await prisma.project.create({ data: body }));
});

projectsRouter.patch('/:id', requirePermission('projects:write'), async (req, res) => {
    const id = idParam(req);
    const body = ProjectBody.partial().parse(req.body);
    const existing = await prisma.project.findUnique({ where: { id }, include: { _count: { select: { children: true } } } });
    if (!existing) throw notFound('Project');
    if (body.parentId !== undefined) {
        await validateParent(body.parentId, id);
        if (body.parentId && existing._count.children) throw unprocessable('This project has its own sub-projects, so it cannot go under another');
    }
    res.json(await prisma.project.update({ where: { id }, data: body }));
});

projectsRouter.delete('/:id', requirePermission('projects:write'), async (req, res) => {
    const project = await prisma.project.findUnique({
        where: { id: idParam(req) },
        include: { _count: { select: { children: true, properties: true, bills: true, journalLines: true } } },
    });
    if (!project) throw notFound('Project');
    const c = project._count;
    if (c.children || c.properties || c.bills || c.journalLines) {
        throw conflict('This project has plots, sub-projects or expenses; mark it Completed instead of deleting it');
    }
    await prisma.project.delete({ where: { id: project.id } });
    res.status(204).end();
});

/** Put plots into a phase: by id, or a whole block. Plots already in another phase move. */
projectsRouter.post('/:id/properties', requirePermission('projects:write'), async (req, res) => {
    const body = z.object({ propertyIds: z.array(z.string().min(1)).max(1000).optional(), block: z.string().trim().optional() })
        .refine((b) => b.propertyIds?.length || b.block !== undefined, 'Choose plots or a block')
        .parse(req.body);
    const project = await prisma.project.findUnique({ where: { id: idParam(req) } });
    if (!project) throw notFound('Project');
    if (project.kind !== 'PHASE') throw unprocessable('Plots belong to phases, not to development works');
    const where = body.propertyIds?.length ? { id: { in: body.propertyIds } } : { block: body.block! };
    const { count } = await prisma.property.updateMany({ where, data: { projectId: project.id } });
    res.json({ assigned: count });
});

projectsRouter.delete('/:id/properties', requirePermission('projects:write'), async (req, res) => {
    const { propertyIds } = z.object({ propertyIds: z.array(z.string().min(1)).min(1).max(1000) }).parse(req.body);
    const { count } = await prisma.property.updateMany({ where: { id: { in: propertyIds }, projectId: idParam(req) }, data: { projectId: null } });
    res.json({ removed: count });
});
