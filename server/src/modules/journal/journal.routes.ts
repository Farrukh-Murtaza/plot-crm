import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { currentUser, requirePermission } from '../../middleware/auth.js';
import { getJournalEntry, listJournalEntries, postJournalEntry, reverseJournalEntry } from './journal.service.js';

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
            }),
        )
        .min(2),
});

const ReverseBody = z.object({
    date: dateSchema,
    reason: z.string().trim().min(1),
});

export const journalRouter = Router();

journalRouter.get('/', requirePermission('journal:read'), async (req, res) => {
    res.json(await listJournalEntries(ListQuery.parse(req.query)));
});

journalRouter.get('/:id', requirePermission('journal:read'), async (req, res) => {
    res.json(await getJournalEntry(idParam(req)));
});

journalRouter.post('/', requirePermission('journal:write'), async (req, res) => {
    const body = ManualEntryBody.parse(req.body);
    const entry = await prisma.$transaction((tx) => postJournalEntry(tx, { ...body, createdBy: currentUser(req).id }));
    res.status(201).json(entry);
});

journalRouter.post('/:id/reverse', requirePermission('journal:write'), async (req, res) => {
    const body = ReverseBody.parse(req.body);
    const reversal = await prisma.$transaction((tx) => reverseJournalEntry(tx, idParam(req), { ...body, createdBy: currentUser(req).id }));
    res.status(201).json(reversal);
});
