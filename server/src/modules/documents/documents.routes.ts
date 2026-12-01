import express, { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { idParam } from '../../lib/params.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

/** Allowed uploads and the bytes each kind of file starts with. */
const FILE_KINDS: Record<string, (b: Buffer) => boolean> = {
    'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
    'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};

export const DOCUMENT_TYPES = [
    'Allotment Letter', 'Booking Form', 'CNIC Copy', 'Transfer Deed', 'Payment Proof',
    'Possession Letter', 'NOC', 'Cancellation Letter', 'Other',
] as const;

const UploadQuery = z.object({
    name: z.string().trim().min(1).max(200),
    type: z.enum(DOCUMENT_TYPES),
    /** Let the plot's owner download it from the customer portal. */
    share: z.stringbool().default(false),
});

const rawFile = express.raw({ type: Object.keys(FILE_KINDS), limit: MAX_DOCUMENT_BYTES });

/** Mounted at /api/properties/:propertyId/documents. Body is the file itself; name and category go in the query. */
export const propertyDocumentsRouter = Router({ mergeParams: true });
propertyDocumentsRouter.use(authenticate);

propertyDocumentsRouter.post('/', requirePermission('properties:write'), rawFile, async (req, res) => {
    const { propertyId } = req.params as { propertyId: string };
    const { name, type, share } = UploadQuery.parse(req.query);
    const mimeType = (req.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
    const check = FILE_KINDS[mimeType];
    if (!check) throw unprocessable('Upload a PDF, JPG, PNG or WebP file');
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw badRequest('The file is empty');
    if (!check(req.body)) throw unprocessable('The file content does not match its type');

    const property = await prisma.property.findUnique({ where: { id: propertyId }, select: { id: true } });
    if (!property) throw notFound('Property');

    const doc = await prisma.$transaction(async (tx) => {
        const created = await tx.document.create({
            data: {
                propertyId, name: name.replace(/[\\/\r\n"]/g, '_'), type, mimeType, size: req.body.length,
                uploadedBy: currentUser(req).name, url: '', sharedWithOwner: share,
                file: { create: { data: req.body } },
            },
        });
        return tx.document.update({ where: { id: created.id }, data: { url: `/api/documents/${created.id}/file` } });
    });
    res.status(201).json(doc);
});

/** Mounted at /api/documents */
export const documentsRouter = Router();
documentsRouter.use(authenticate);

/** The file itself. `?download=1` saves it instead of opening it in the browser. */
documentsRouter.get('/:id/file', requirePermission('properties:read'), async (req, res) => {
    const doc = await prisma.document.findUnique({ where: { id: idParam(req) }, include: { file: true } });
    if (!doc?.file) throw notFound('Document');
    const disposition = req.query.download ? 'attachment' : 'inline';
    res.set({
        'Content-Type': doc.mimeType ?? 'application/octet-stream',
        'Content-Length': String(doc.file.data.length),
        'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(doc.name)}`,
        'Cache-Control': 'private, no-store',
    });
    res.end(Buffer.from(doc.file.data));
});

/** Share with / hide from the plot's owner in the portal. */
documentsRouter.patch('/:id', requirePermission('properties:write'), async (req, res) => {
    const { sharedWithOwner } = z.object({ sharedWithOwner: z.boolean() }).parse(req.body);
    const doc = await prisma.document.findUnique({ where: { id: idParam(req) }, select: { id: true } });
    if (!doc) throw notFound('Document');
    res.json(await prisma.document.update({ where: { id: doc.id }, data: { sharedWithOwner } }));
});

documentsRouter.delete('/:id', requirePermission('properties:write'), async (req, res) => {
    const doc = await prisma.document.findUnique({ where: { id: idParam(req) }, select: { id: true } });
    if (!doc) throw notFound('Document');
    await prisma.document.delete({ where: { id: doc.id } });
    res.status(204).end();
});
