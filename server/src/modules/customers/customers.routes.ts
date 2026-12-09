import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { conflict, notFound } from '../../lib/errors.js';
import { MISSING_DETAILS_WHERE, findDuplicates, mergeCustomers, missingFields } from './customerQuality.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { PersonBody } from './person.schema.js';

const ListQuery = z.object({
    q: z.string().trim().optional(), // name, CNIC or phone
    status: z.enum(['active', 'inactive']).optional(),
    /** Only customers whose CNIC, phone, address… are placeholders from the import. */
    missing: z.stringbool().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

export const customersRouter = Router();
customersRouter.use(authenticate);

customersRouter.get('/', requirePermission('customers:read'), async (req, res) => {
    const q = ListQuery.parse(req.query);
    const where = {
        status: q.status,
        mergedIntoId: null,
        ...(q.missing && MISSING_DETAILS_WHERE),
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
            include: {
                ownerships: { where: { endedAt: null }, select: { property: { select: { id: true, number: true, block: true } } } },
                nomineeFor: { select: { property: { select: { id: true, number: true, block: true } } } },
            },
        }),
    ]);
    res.json({
        total, page: q.page, pageSize: q.pageSize,
        items: items.map(({ ownerships, nomineeFor, ...p }) => ({
            ...p,
            missing: missingFields(p),
            propertiesOwned: ownerships.map((o) => o.property),
            nomineeOn: nomineeFor.map((n) => n.property),
        })),
    });
});

/** Groups of customers that look like the same person (same phone or same name). */
customersRouter.get('/duplicates', requirePermission('customers:read'), async (_req, res) => {
    res.json(await findDuplicates());
});

/** Keeps :id and folds `fromId` into it: plots, payments and ledger balances move over. */
customersRouter.post('/:id/merge', requirePermission('customers:merge'), async (req, res) => {
    const { fromId } = z.object({ fromId: z.string().min(1).max(64) }).parse(req.body);
    res.json(await mergeCustomers(idParam(req), fromId, currentUser(req).id));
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

/** Only a customer with no history can be deleted; anyone else should be set to inactive. */
customersRouter.delete('/:id', requirePermission('customers:delete'), async (req, res) => {
    const person = await prisma.person.findUnique({
        where: { id: idParam(req) },
        include: {
            _count: { select: { ownerships: true, nomineeFor: true, nomineesAppointed: true, payments: true, journalLines: true, transfersIn: true, transfersOut: true } },
            user: { select: { id: true } },
        },
    });
    if (!person) throw notFound('Customer');
    const c = person._count;
    const reason =
        c.ownerships ? 'has owned a plot' :
        c.nomineeFor || c.nomineesAppointed ? 'is linked to a nominee record' :
        c.payments || c.journalLines ? 'has payments in the books' :
        c.transfersIn || c.transfersOut ? 'is part of a transfer' :
        person.user ? 'has a portal login' : null;
    if (reason) throw conflict(`This customer ${reason}. Set them to inactive instead.`);
    await prisma.person.delete({ where: { id: person.id } });
    res.status(204).end();
});
