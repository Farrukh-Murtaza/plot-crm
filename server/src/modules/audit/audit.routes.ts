import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema } from '../../lib/money.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';

const Query = z.object({
    q: z.string().trim().optional(),
    entity: z.string().trim().optional(),
    entityId: z.string().trim().optional(),
    userId: z.string().trim().optional(),
    /** staff: changes made in the office app (and by maintenance scripts); customers: made in the customer portal. */
    who: z.enum(['staff', 'customers']).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

/** The audit trail, newest first. Admins only. */
export const auditRouter = Router();
auditRouter.use(authenticate, requirePermission('audit:read'));

auditRouter.get('/', async (req, res) => {
    const q = Query.parse(req.query);
    const to = q.to && new Date(q.to.getTime() + 24 * 60 * 60 * 1000);
    const customerIds = q.who
        ? (await prisma.user.findMany({ where: { role: { kind: 'CUSTOMER' } }, select: { id: true } })).map((u) => u.id)
        : [];
    const byWho = q.who === 'customers'
        ? { userId: { in: customerIds } }
        : q.who === 'staff'
            ? { OR: [{ userId: null }, { userId: { notIn: customerIds } }] }
            : {};
    const where = {
        AND: [byWho],
        entity: q.entity || undefined,
        entityId: q.entityId || undefined,
        userId: q.userId || undefined,
        at: q.from || to ? { gte: q.from, lt: to } : undefined,
        ...(q.q && { OR: [{ summary: { contains: q.q, mode: 'insensitive' as const } }, { userName: { contains: q.q, mode: 'insensitive' as const } }] }),
    };
    const [total, items, entities] = await prisma.$transaction([
        prisma.auditLog.count({ where }),
        prisma.auditLog.findMany({ where, orderBy: { at: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
        prisma.auditLog.findMany({ where: byWho, distinct: ['entity'], select: { entity: true }, orderBy: { entity: 'asc' } }),
    ]);
    res.json({ total, page: q.page, pageSize: q.pageSize, items, entities: entities.map((e) => e.entity) });
});
