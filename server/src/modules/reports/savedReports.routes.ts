import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { idParam } from '../../lib/params.js';
import { notFound } from '../../lib/errors.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';

const Body = z.object({
    name: z.string().trim().min(1).max(120),
    type: z.enum(['payments', 'inventory', 'customers', 'installments']),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    propertyStatus: z.enum(['all', 'available', 'sold', 'reserved', 'pending']).optional(),
});

type Row = { id: string; name: string; type: string; config: unknown; createdAt: Date; createdBy: string | null };
/** Flat, as the Reports page uses it: { id, name, type, from?, to?, propertyStatus?, createdAt }. */
const out = (r: Row) => ({ ...(r.config as object), id: r.id, name: r.name, type: r.type, createdAt: r.createdAt.toISOString().slice(0, 10), createdBy: r.createdBy });

/** Report layouts saved from the Reports page, shared by all staff. */
export const savedReportsRouter = Router();
savedReportsRouter.use(authenticate, requirePermission('reports:portfolio'));

savedReportsRouter.get('/', async (_req, res) => {
    res.json((await prisma.savedReport.findMany({ orderBy: { createdAt: 'desc' } })).map(out));
});

savedReportsRouter.post('/', async (req, res) => {
    const { name, type, ...config } = Body.parse(req.body);
    const user = currentUser(req);
    res.status(201).json(out(await prisma.savedReport.create({ data: { name, type, config, createdById: user.id, createdBy: user.name } })));
});

savedReportsRouter.put('/:id', async (req, res) => {
    const id = idParam(req);
    if (!(await prisma.savedReport.findUnique({ where: { id } }))) throw notFound('Report');
    const { name, type, ...config } = Body.parse(req.body);
    res.json(out(await prisma.savedReport.update({ where: { id }, data: { name, type, config } })));
});

savedReportsRouter.delete('/:id', async (req, res) => {
    const id = idParam(req);
    if (!(await prisma.savedReport.findUnique({ where: { id } }))) throw notFound('Report');
    await prisma.savedReport.delete({ where: { id } });
    res.status(204).end();
});
