import { Router } from 'express';
import { z } from 'zod';
import { dateSchema } from '../../lib/money.js';
import { can, requirePermission } from '../../middleware/auth.js';
import { getBalanceSheet, getIncomeStatement, getOverview, getPortfolio, getTrialBalance } from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.get('/trial-balance', requirePermission('reports:trial-balance'), async (req, res) => {
    const { asOf } = z.object({ asOf: dateSchema.optional() }).parse(req.query);
    res.json(await getTrialBalance(asOf));
});

/** Dashboard numbers. Money needs dashboard:money; cash, bank and spending also need accounts:read. */
reportsRouter.get('/overview', requirePermission('dashboard:view'), async (req, res) => {
    const money = can(req, 'dashboard:money');
    res.json(await getOverview({ money, books: money && can(req, 'accounts:read') }));
});

/** Every plot with owner, terms, payments and summary: feeds the Reports page. */
reportsRouter.get('/portfolio', requirePermission('reports:portfolio'), async (_req, res) => {
    res.json(await getPortfolio());
});

/** Profit & loss for a period (both dates inclusive; omit for all time). */
reportsRouter.get('/income-statement', requirePermission('reports:income-statement'), async (req, res) => {
    const range = z.object({ from: dateSchema.optional(), to: dateSchema.optional() }).parse(req.query);
    res.json(await getIncomeStatement(range));
});

reportsRouter.get('/balance-sheet', requirePermission('reports:balance-sheet'), async (req, res) => {
    const { asOf } = z.object({ asOf: dateSchema.optional() }).parse(req.query);
    res.json(await getBalanceSheet(asOf));
});
