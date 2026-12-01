import { Router } from 'express';
import { z } from 'zod';
import { dateSchema } from '../../lib/money.js';
import { getTrialBalance } from './reports.service.js';

export const reportsRouter = Router();

reportsRouter.get('/trial-balance', async (req, res) => {
    const { asOf } = z.object({ asOf: dateSchema.optional() }).parse(req.query);
    res.json(await getTrialBalance(asOf));
});
