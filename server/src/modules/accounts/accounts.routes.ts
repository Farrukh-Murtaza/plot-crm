import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { dateSchema } from '../../lib/money.js';
import { can, requireAnyPermission, requirePermission } from '../../middleware/auth.js';
import { buildTree, createAccount, getAccountLedger, listAccountsWithBalances, updateAccount } from './accounts.service.js';

const ListQuery = z.object({
    view: z.enum(['flat', 'tree']).default('tree'),
    includeInactive: z.stringbool().default(false),
    /** Balances up to and including this date (default: everything posted). */
    asOf: dateSchema.optional(),
});

const CreateBody = z.object({
    code: z.string().trim().regex(/^\d{4,6}$/, 'Account code must be 4–6 digits'),
    name: z.string().trim().min(1),
    parentId: z.string().min(1),
    isGroup: z.boolean().default(false),
    normalBalance: z.enum(['DEBIT', 'CREDIT']).optional(),
    description: z.string().trim().optional(),
});

const UpdateBody = z.object({
    name: z.string().trim().min(1).optional(),
    description: z.string().trim().nullable().optional(),
    isActive: z.boolean().optional(),
});

const LedgerQuery = z.object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
});

export const accountsRouter = Router();

/** Forms that post (expenses, vouchers) need the heads; only accounts:read sees the balances. */
accountsRouter.get('/', requireAnyPermission('accounts:read', 'expenses:write', 'journal:write'), async (req, res) => {
    const q = ListQuery.parse(req.query);
    const all = await listAccountsWithBalances({ includeInactive: q.includeInactive, asOf: q.asOf });
    const seeBalances = can(req, 'accounts:read');
    const accounts = all.map((a) => (seeBalances ? a : { ...a, balance: null }));
    res.json(q.view === 'tree' ? buildTree(accounts) : accounts);
});

accountsRouter.post('/', requirePermission('accounts:write'), async (req, res) => {
    res.status(201).json(await createAccount(CreateBody.parse(req.body)));
});

accountsRouter.patch('/:id', requirePermission('accounts:write'), async (req, res) => {
    res.json(await updateAccount(idParam(req), UpdateBody.parse(req.body)));
});

accountsRouter.get('/:id/ledger', requirePermission('accounts:read'), async (req, res) => {
    res.json(await getAccountLedger(idParam(req), LedgerQuery.parse(req.query)));
});
