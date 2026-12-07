/** Staff side of the public website: prices, contact details, amenities, and enquiries. */
import express, { Router, type Request } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { moneySchema } from '../../lib/money.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { ACCEPTED, ASSET_KINDS, MAX_ASSET_BYTES, forgetBranding, publicBranding, type AssetKind } from './branding.js';
import { idParam } from '../../lib/params.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';

const percent = moneySchema.refine((v) => Number(v) <= 100, 'Must be 0–100 (%)');
const text = (max: number) => z.string().trim().max(max);

const WebsiteSettingsBody = z.object({
    defaultRatePerMarla: moneySchema,
    defaultCornerPremium: percent,
    defaultParkFacePremium: percent,
    companyPhone: text(40),
    companyWhatsapp: text(40),
    companyEmail: z.union([z.literal(''), z.email()]),
    companyAddress: text(300),
    companyAddressUr: text(300),
    officeHours: text(120),
    officeHoursUr: text(120),
    siteTitle: text(80),
    tagline: text(200),
}).partial();

const ICON = z.string().trim().regex(/^[a-z0-9-]{1,40}$/, 'Choose an icon');
const AmenityBody = z.object({
    nameEn: text(80).min(1, 'Enter the name in English'),
    nameUr: text(80).default(''),
    icon: ICON.default('check'),
    isActive: z.boolean().default(true),
});

export const websiteRouter = Router();
websiteRouter.use(authenticate);

const WEBSITE_FIELDS = {
    defaultRatePerMarla: true, defaultCornerPremium: true, defaultParkFacePremium: true,
    companyPhone: true, companyWhatsapp: true, companyEmail: true, companyAddress: true,
    companyAddressUr: true, officeHours: true, officeHoursUr: true,
    siteTitle: true, tagline: true,
} as const;

websiteRouter.get('/settings', requirePermission('website:manage'), async (_req, res) => {
    res.json(await prisma.settings.findUnique({ where: { id: 1 }, select: WEBSITE_FIELDS }));
});

/** Prices and contact details shown on the website. Prices are also the booking form's defaults. */
websiteRouter.patch('/settings', requirePermission('website:manage'), async (req, res) => {
    const data = WebsiteSettingsBody.parse(req.body);
    const saved = await prisma.settings.update({ where: { id: 1 }, data, select: WEBSITE_FIELDS });
    forgetBranding();
    res.json(saved);
});

/* --------------------------------- branding --------------------------------- */

const assetKind = (req: Request) => {
    const kind = z.enum(ASSET_KINDS as [AssetKind, ...AssetKind[]]).safeParse(req.params.kind);
    if (!kind.success) throw notFound('Image');
    return kind.data;
};

const rawImage = express.raw({ type: () => true, limit: MAX_ASSET_BYTES });

/** Upload the logo or favicon: the body is the image file itself. */
websiteRouter.post('/assets/:kind', requirePermission('website:manage'), rawImage, async (req, res) => {
    const kind = assetKind(req);
    const mimeType = (req.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    const check = ACCEPTED[kind][mimeType];
    if (!check) throw unprocessable(kind === 'logo' ? 'Upload a PNG, JPG, WebP or SVG image' : 'Upload a PNG, SVG or ICO image');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw badRequest('The file is empty');
    if (!check(req.body)) throw unprocessable('The file content does not match its type');
    const data = new Uint8Array(req.body);
    await prisma.siteAsset.upsert({ where: { kind }, create: { kind, mimeType, data }, update: { mimeType, data } });
    forgetBranding();
    res.json(await publicBranding());
});

websiteRouter.delete('/assets/:kind', requirePermission('website:manage'), async (req, res) => {
    await prisma.siteAsset.deleteMany({ where: { kind: assetKind(req) } });
    forgetBranding();
    res.json(await publicBranding());
});

/* --------------------------------- amenities -------------------------------- */

websiteRouter.get('/amenities', requirePermission('website:manage'), async (_req, res) => {
    res.json(await prisma.amenity.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }));
});

websiteRouter.post('/amenities', requirePermission('website:manage'), async (req, res) => {
    const body = AmenityBody.parse(req.body);
    const last = await prisma.amenity.aggregate({ _max: { sortOrder: true } });
    res.status(201).json(await prisma.amenity.create({ data: { ...body, sortOrder: (last._max.sortOrder ?? 0) + 1 } }));
});

websiteRouter.patch('/amenities/:id', requirePermission('website:manage'), async (req, res) => {
    const id = idParam(req);
    if (!(await prisma.amenity.findUnique({ where: { id } }))) throw notFound('Amenity');
    res.json(await prisma.amenity.update({ where: { id }, data: AmenityBody.partial().parse(req.body) }));
});

websiteRouter.delete('/amenities/:id', requirePermission('website:manage'), async (req, res) => {
    const id = idParam(req);
    if (!(await prisma.amenity.findUnique({ where: { id } }))) throw notFound('Amenity');
    await prisma.amenity.delete({ where: { id } });
    res.status(204).end();
});

/** New order of all amenities: `{ ids: [...] }`, first shown first. */
websiteRouter.post('/amenities/reorder', requirePermission('website:manage'), async (req, res) => {
    const { ids } = z.object({ ids: z.array(z.string().min(1)).min(1).max(200) }).parse(req.body);
    await prisma.$transaction(ids.map((id, i) => prisma.amenity.update({ where: { id }, data: { sortOrder: i + 1 } })));
    res.json(await prisma.amenity.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }));
});

/* --------------------------------- enquiries -------------------------------- */

websiteRouter.get('/enquiries', requirePermission('enquiries:manage'), async (req, res) => {
    const { status } = z.object({ status: z.enum(['NEW', 'CONTACTED', 'CLOSED']).optional() }).parse(req.query);
    const [items, counts] = await Promise.all([
        prisma.enquiry.findMany({
            where: { status },
            orderBy: { createdAt: 'desc' },
            take: 300,
            include: {
                property: { select: { id: true, number: true, block: true, size: true, status: true } },
                handledBy: { select: { name: true } },
            },
        }),
        prisma.enquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    res.json({
        items: items.map(({ ip: _ip, ...e }) => e),
        counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    });
});

websiteRouter.patch('/enquiries/:id', requirePermission('enquiries:manage'), async (req, res) => {
    const body = z.object({ status: z.enum(['NEW', 'CONTACTED', 'CLOSED']).optional(), staffNote: text(1000).nullable().optional() }).parse(req.body);
    const id = idParam(req);
    if (!(await prisma.enquiry.findUnique({ where: { id } }))) throw notFound('Enquiry');
    res.json(await prisma.enquiry.update({
        where: { id },
        data: { ...body, handledById: currentUser(req).id },
        include: { property: { select: { id: true, number: true, block: true, size: true, status: true } }, handledBy: { select: { name: true } } },
    }));
});
