/**
 * Public website API: no sign-in. Only what a visitor may see: company contact
 * details, prices, amenities, and each plot's size, dimensions, roads and
 * whether it is available. Never owner names, payments or any customer data.
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { Decimal } from '../../lib/money.js';
import { sendMail } from '../../lib/mailer.js';
import { formatDateTime } from '../../lib/dates.js';
import { notFound } from '../../lib/errors.js';
import { ASSET_KINDS, getBranding, publicBranding, type AssetKind } from './branding.js';

export const publicRouter = Router();

type PublicStatus = 'available' | 'booked' | 'hold';
const publicStatus = (s: string): PublicStatus => (s === 'available' ? 'available' : s === 'pending' ? 'hold' : 'booked');

publicRouter.get('/site', async (_req, res) => {
    const [settings, amenities, plots] = await Promise.all([
        prisma.settings.findUnique({ where: { id: 1 } }),
        prisma.amenity.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true, nameEn: true, nameUr: true, icon: true } }),
        prisma.property.findMany({
            select: { id: true, number: true, block: true, street: true, size: true, widthFt: true, lengthFt: true, isCorner: true, isParkFace: true, isFortyFeet: true, status: true },
        }),
    ]);
    const rate = settings?.defaultRatePerMarla ?? new Decimal(0);
    const corner = settings?.defaultCornerPremium ?? new Decimal(0);
    const park = settings?.defaultParkFacePremium ?? new Decimal(0);

    res.set('Cache-Control', 'no-store');
    res.json({
        company: {
            name: settings?.companyName ?? '',
            siteTitle: settings?.siteTitle || settings?.companyName || '',
            tagline: settings?.tagline ?? '',
            phone: settings?.companyPhone ?? '',
            whatsapp: settings?.companyWhatsapp || settings?.companyPhone || '',
            email: settings?.companyEmail ?? '',
            address: settings?.companyAddress ?? '',
            addressUr: settings?.companyAddressUr ?? '',
            hours: settings?.officeHours ?? '',
            hoursUr: settings?.officeHoursUr ?? '',
        },
        pricing: { ratePerMarla: rate, cornerPremium: corner, parkFacePremium: park },
        amenities,
        plots: plots.map((p) => {
            const marla = new Decimal(p.size || 0);
            const factor = new Decimal(1).plus(p.isCorner ? corner.div(100) : 0).plus(p.isParkFace ? park.div(100) : 0);
            return {
                number: p.number, block: p.block, street: p.street, size: p.size,
                widthFt: p.widthFt, lengthFt: p.lengthFt,
                isCorner: p.isCorner, isParkFace: p.isParkFace, isFortyFeet: p.isFortyFeet,
                status: publicStatus(p.status),
                // Indicative: size × rate, plus the corner and park-facing premiums.
                price: rate.gt(0) && marla.gt(0) ? marla.times(rate).times(factor).toDecimalPlaces(0) : null,
            };
        }),
        updatedAt: new Date(),
    });
});

/** Title, tagline, logo and favicon: read by every page (sign-in, admin tabs, website). */
publicRouter.get('/branding', async (_req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.json(await publicBranding());
});

/** The logo / favicon image. URLs carry ?v=<last change>, so browsers may cache them for long. */
publicRouter.get('/asset/:kind', async (req, res) => {
    const kind = z.enum(ASSET_KINDS as [AssetKind, ...AssetKind[]]).safeParse(req.params.kind);
    const asset = kind.success ? await prisma.siteAsset.findUnique({ where: { kind: kind.data } }) : null;
    if (!asset) throw notFound('Image');
    res.set({
        'Content-Type': asset.mimeType,
        'Content-Length': String(asset.data.length),
        'Cache-Control': req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
        // An uploaded SVG can't run scripts even if opened directly.
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:",
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
    });
    res.end(Buffer.from(asset.data));
});

/** Five enquiries per 15 minutes per address: enough for a family, not for a spam script. */
const enquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many messages from this connection. Please call the office instead, or try again later.' },
});

const EnquiryBody = z.object({
    name: z.string().trim().min(2, 'Enter your name').max(80),
    phone: z.string().trim().transform((v) => v.replace(/[\s-]/g, '').replace(/^\+?92/, '0'))
        .pipe(z.string().regex(/^03\d{9}$/, 'Enter an 11-digit mobile number, e.g. 0300-1234567')),
    interest: z.enum(['BUY_PLOT', 'SITE_VISIT']),
    contactVia: z.enum(['PHONE', 'WHATSAPP']),
    message: z.string().trim().max(1000).optional(),
    plotNumber: z.string().trim().max(20).optional(),
    /** Honeypot: a hidden field people never fill in. Bots do. */
    website: z.string().optional(),
});

publicRouter.post('/enquiries', enquiryLimiter, async (req, res) => {
    const body = EnquiryBody.parse(req.body);
    if (body.website) {
        // Looks like a bot. Answer as usual so it learns nothing, but keep nothing.
        res.status(201).json({ ok: true });
        return;
    }
    const property = body.plotNumber
        ? await prisma.property.findFirst({ where: { number: body.plotNumber }, select: { id: true, number: true, block: true } })
        : null;
    const enquiry = await prisma.enquiry.create({
        data: {
            name: body.name, phone: body.phone, interest: body.interest, contactVia: body.contactVia,
            message: body.message || null, propertyId: property?.id ?? null, ip: req.ip,
        },
    });
    res.status(201).json({ ok: true });

    // Tell the office by email; a failed email never loses the enquiry (it's saved above).
    void notifyOffice(enquiry.id, property ? `${property.block ? `${property.block}-` : ''}${property.number}` : null).catch((err) =>
        console.error('Enquiry email failed:', err instanceof Error ? err.message : err));
});

async function notifyOffice(enquiryId: string, plot: string | null) {
    const [settings, e] = await Promise.all([
        prisma.settings.findUnique({ where: { id: 1 } }),
        prisma.enquiry.findUniqueOrThrow({ where: { id: enquiryId } }),
    ]);
    if (!settings?.companyEmail) return;
    const lines = [
        `New enquiry from the website (${formatDateTime(e.createdAt)})`,
        '',
        `Name: ${e.name}`,
        `Mobile: ${e.phone}`,
        `Interested in: ${e.interest === 'BUY_PLOT' ? 'Buying a plot' : 'Booking a site visit'}`,
        `Reach by: ${e.contactVia === 'WHATSAPP' ? 'WhatsApp' : 'Phone call'}`,
        ...(plot ? [`Plot: ${plot}`] : []),
        ...(e.message ? ['', e.message] : []),
        '',
        'Open Website > Enquiries in the CRM to mark it as contacted.',
    ];
    await sendMail({ to: settings.companyEmail, subject: `Website enquiry: ${e.name}${plot ? ` (Plot ${plot})` : ''}`, text: lines.join('\n') });
}
