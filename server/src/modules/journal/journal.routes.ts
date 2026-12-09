import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { currentUser, requirePermission } from '../../middleware/auth.js';
import { REVERSIBLE_SOURCES, amendEntry, formatEntryNo, getJournalEntry, listJournalEntries, postCashBook, postJournalEntry, recordRevision, reverseJournalEntry, setChecked, voucherNeighbors } from './journal.service.js';
import { conflict, notFound } from '../../lib/errors.js';

import { JournalSource } from '../../generated/prisma/enums.js';

/** Taken from the schema, so a new entry type is filterable without editing this list. */
const JOURNAL_SOURCES = Object.values(JournalSource);

const ListQuery = z.object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    sourceType: z.enum(JOURNAL_SOURCES).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

/** A manual journal voucher. Automatic sources (PAYMENT, BILLING…) are posted by their own modules. */
const ManualEntryBody = z.object({
    date: dateSchema,
    description: z.string().trim().min(1),
    reference: z.string().trim().optional(),
    sourceType: z.enum(['MANUAL', 'OPENING']).default('MANUAL'),
    lines: z
        .array(
            z.object({
                accountId: z.string().min(1),
                debit: moneySchema.optional(),
                credit: moneySchema.optional(),
                memo: z.string().trim().optional(),
                personId: z.string().optional(),
                propertyId: z.string().optional(),
                projectId: z.string().optional(),
                vendorId: z.string().optional(),
            }),
        )
        .min(2),
});

const ContextQuery = z.object({
    accountId: z.string().min(1).optional(),
    vendorId: z.string().min(1).optional(),
    projectId: z.string().min(1).optional(),
    sourceType: z.enum(JOURNAL_SOURCES).optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    unchecked: z.stringbool().optional(),
});

const CashBookBody = z.object({
    rows: z
        .array(
            z.object({
                date: dateSchema,
                accountId: z.string().min(1, 'Choose a head'),
                paidFromId: z.string().min(1, 'Choose where it was paid from'),
                amount: moneySchema,
                description: z.string().trim().min(1, 'Write a detail').max(300),
                reference: z.string().trim().max(100).optional(),
                projectId: z.string().min(1).optional(),
                vendorId: z.string().min(1).optional(),
            }),
        )
        .min(1)
        .max(300),
});

/** An edited hand-typed voucher: the new version, and why. */
const AmendBody = ManualEntryBody.omit({ sourceType: true }).extend({
    reason: z.string().trim().min(3, 'Say why it is being changed').max(300),
});

const ReverseBody = z.object({
    date: dateSchema,
    reason: z.string().trim().min(1),
});

export const journalRouter = Router();

journalRouter.get('/', requirePermission('journal:read'), async (req, res) => {
    res.json(await listJournalEntries(ListQuery.parse(req.query)));
});

/** One voucher per row, all or nothing: the day's cash book. */
journalRouter.post('/bulk', requirePermission('journal:write'), async (req, res) => {
    const { rows } = CashBookBody.parse(req.body);
    res.status(201).json({ posted: await postCashBook(rows, currentUser(req).id) });
});

/** Previous / next voucher in the list it was opened from. */
journalRouter.get('/:id/neighbors', requirePermission('journal:read'), async (req, res) => {
    res.json(await voucherNeighbors(idParam(req), ContextQuery.parse(req.query)));
});

/** Tick a voucher as checked (tallying). */
journalRouter.post('/:id/check', requirePermission('journal:check'), async (req, res) => {
    const { checked } = z.object({ checked: z.boolean() }).parse(req.body);
    res.json(await setChecked(idParam(req), checked, currentUser(req).name));
});

journalRouter.get('/:id', requirePermission('journal:read'), async (req, res) => {
    res.json(await getJournalEntry(idParam(req)));
});

journalRouter.post('/', requirePermission('journal:write'), async (req, res) => {
    const body = ManualEntryBody.parse(req.body);
    const entry = await prisma.$transaction((tx) => postJournalEntry(tx, { ...body, createdBy: currentUser(req).id }));
    res.status(201).json(entry);
});

journalRouter.post('/:id/reverse', requirePermission('journal:reverse'), async (req, res) => {
    const body = ReverseBody.parse(req.body);
    const user = currentUser(req);
    const id = idParam(req);
    const reversal = await prisma.$transaction(async (tx) => {
        const reversal = await reverseJournalEntry(tx, id, { ...body, createdBy: user.id });
        await recordRevision(tx, { entity: 'voucher', entityId: id, action: 'reverse', before: {}, reason: body.reason, userId: user.id, userName: user.name, reversalEntryId: reversal.id });
        return reversal;
    });
    res.status(201).json(reversal);
});

/**
 * Edit a hand-typed voucher. The old one is reversed on its own date and the new
 * version posted in its place, linked to it; the change is kept in its history.
 * Automatic vouchers are edited from the payment or expense they came from.
 */
journalRouter.post('/:id/amend', requirePermission('journal:edit'), async (req, res) => {
    const { reason, ...next } = AmendBody.parse(req.body);
    const user = currentUser(req);
    const result = await prisma.$transaction(async (tx) => {
        const original = await tx.journalEntry.findUnique({ where: { id: idParam(req) }, select: { id: true, entryNo: true, sourceType: true } });
        if (!original) throw notFound('Voucher');
        if (!REVERSIBLE_SOURCES.includes(original.sourceType)) {
            throw conflict(`${formatEntryNo(original.entryNo)} was made by a ${original.sourceType.toLowerCase()}; edit it from there`);
        }
        return amendEntry(tx, original.id, next, { reason, userId: user.id, userName: user.name });
    });
    res.status(201).json(result.entry);
});
