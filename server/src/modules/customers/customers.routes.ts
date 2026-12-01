import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { PersonBody } from './person.schema.js';

const ListQuery = z.object({
    q: z.string().trim().optional(), // name, CNIC or phone
    status: z.enum(['active', 'inactive']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const customersRouter = Router();
customersRouter.use(authenticate);

customersRouter.get('/', requirePermission('customers:read'), async (req, res) => {
    const q = ListQuery.parse(req.query);
    const where = {
        status: q.status,
        ...(q.q && {
            OR: [
                { name: { contains: q.q, mode: 'insensitive' as const } },
                { cnic: { contains: q.q } },
                { phone: { contains: q.q } },
            ],
        }),
    };
    const [total, items] = await prisma.$transaction([
        prisma.person.count({ where }),
        prisma.person.findMany({
            where,
            orderBy: { name: 'asc' },
            skip: (q.page - 1) * q.pageSize,
            take: q.pageSize,
            include: { _count: { select: { ownerships: { where: { endedAt: null } } } } },
        }),
    ]);
    res.json({
        total, page: q.page, pageSize: q.pageSize,
        items: items.map(({ _count, ...p }) => ({ ...p, propertiesOwned: _count.ownerships })),
    });
});

customersRouter.get('/:id', requirePermission('customers:read'), async (req, res) => {
    const person = await prisma.person.findUnique({
        where: { id: idParam(req) },
        include: {
            ownerships: { include: { property: true }, orderBy: { registeredAt: 'desc' } },
            nomineeFor: { include: { property: { select: { id: true, number: true, block: true } }, owner: { select: { id: true, name: true } } } },
            user: { select: { id: true, isActive: true, lastLoginAt: true } },
        },
    });
    if (!person) throw notFound('Customer');
    const { ownerships, user, ...rest } = person;
    res.json({
        ...rest,
        currentProperties: ownerships.filter((o) => !o.endedAt),
        previousProperties: ownerships.filter((o) => o.endedAt),
        portalAccess: user, // null = no customer login yet
    });
});

customersRouter.get('/:id/payments', requirePermission('customers:read', 'payments:read'), async (req, res) => {
    res.json(
        await prisma.payment.findMany({
            where: { personId: idParam(req) },
            include: { property: { select: { id: true, number: true, block: true } } },
            orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        }),
    );
});

customersRouter.post('/', requirePermission('customers:write'), async (req, res) => {
    res.status(201).json(await prisma.person.create({ data: PersonBody.parse(req.body) }));
});

customersRouter.patch('/:id', requirePermission('customers:write'), async (req, res) => {
    res.json(await prisma.person.update({ where: { id: idParam(req) }, data: PersonBody.partial().parse(req.body) }));
});
