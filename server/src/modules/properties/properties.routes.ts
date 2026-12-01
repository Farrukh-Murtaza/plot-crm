import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { notFound, unprocessable } from '../../lib/errors.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { getPropertyDetail } from './properties.service.js';
import { buildStatement } from './statement.service.js';

const STATUSES = ['available', 'sold', 'reserved', 'pending'] as const;

const ListQuery = z.object({
    status: z.enum(STATUSES).optional(),
    size: z.string().optional(), // marla, e.g. "5"
    block: z.string().optional(),
    q: z.string().trim().optional(), // plot number or owner name / CNIC
    isCorner: z.stringbool().optional(),
    isParkFace: z.stringbool().optional(),
    isFortyFeet: z.stringbool().optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(500).default(100),
});

const dimension = z.coerce.number().min(0).max(10_000);

const PropertyBody = z.object({
    number: z.string().trim().min(1).max(20),
    block: z.string().trim().max(20).default(''),
    street: z.string().trim().max(50).default(''),
    size: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Size is the number of marla, e.g. "5" or "7.5"'),
    widthFt: dimension,
    lengthFt: dimension,
    isCorner: z.boolean().default(false),
    isParkFace: z.boolean().default(false),
    isFortyFeet: z.boolean().default(false),
    projectId: z.string().nullable().optional(),
});

export const propertiesRouter = Router();
propertiesRouter.use(authenticate);

propertiesRouter.get('/', requirePermission('properties:read'), async (req, res) => {
    const q = ListQuery.parse(req.query);
    const where = {
        status: q.status,
        size: q.size,
        block: q.block,
        isCorner: q.isCorner,
        isParkFace: q.isParkFace,
        isFortyFeet: q.isFortyFeet,
        ...(q.q && {
            OR: [
                { number: q.q },
                { ownerships: { some: { endedAt: null, person: { name: { contains: q.q, mode: 'insensitive' as const } } } } },
                { ownerships: { some: { endedAt: null, person: { cnic: { contains: q.q } } } } },
            ],
        }),
    };
    // Plot numbers are strings, and Postgres would sort "10" before "2". A society has
    // at most a few thousand plots, so sort the matching keys here, then load one page.
    const keys = await prisma.property.findMany({ where, select: { id: true, block: true, number: true } });
    keys.sort((a, b) => a.block.localeCompare(b.block) || a.number.localeCompare(b.number, undefined, { numeric: true }));
    const pageIds = keys.slice((q.page - 1) * q.pageSize, q.page * q.pageSize).map((k) => k.id);

    const rows = await prisma.property.findMany({
        where: { id: { in: pageIds } },
        include: {
            ownerships: { where: { endedAt: null }, take: 1, include: { person: { select: { id: true, name: true, cnic: true, phone: true } } } },
            financials: { select: { totalAmount: true } },
        },
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    res.json({
        total: keys.length, page: q.page, pageSize: q.pageSize,
        items: pageIds.map((id) => {
            const { ownerships, ...p } = byId.get(id)!;
            return { ...p, owner: ownerships[0]?.person ?? null };
        }),
    });
});

propertiesRouter.get('/:id', requirePermission('properties:read'), async (req, res) => {
    res.json(await getPropertyDetail(idParam(req), { includeInternal: true }));
});

/** Printable account statement. */
propertiesRouter.get('/:id/statement', requirePermission('payments:read'), async (req, res) => {
    res.json(await buildStatement(idParam(req)));
});

propertiesRouter.post('/', requirePermission('properties:write'), async (req, res) => {
    res.status(201).json(await prisma.property.create({ data: PropertyBody.parse(req.body) }));
});

propertiesRouter.post('/:id/notes', requirePermission('properties:write'), async (req, res) => {
    const { content } = z.object({ content: z.string().trim().min(1).max(5000) }).parse(req.body);
    const property = await prisma.property.findUnique({ where: { id: idParam(req) }, select: { id: true } });
    if (!property) throw notFound('Property');
    res.status(201).json(await prisma.note.create({ data: { propertyId: property.id, content, createdBy: currentUser(req).name } }));
});

/** Plot details. Status changes on sale/transfer happen through /sale; here only available ↔ pending. */
propertiesRouter.patch('/:id', requirePermission('properties:write'), async (req, res) => {
    const body = PropertyBody.partial().extend({ status: z.enum(['available', 'pending']).optional() }).parse(req.body);
    const property = await prisma.property.findUnique({
        where: { id: idParam(req) },
        include: { ownerships: { where: { endedAt: null }, take: 1 } },
    });
    if (!property) throw notFound('Property');
    if (body.status && property.ownerships.length) {
        throw unprocessable('This plot has an owner; its status is managed by the sale / transfer process');
    }
    res.json(await prisma.property.update({ where: { id: property.id }, data: body }));
});
