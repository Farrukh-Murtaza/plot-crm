import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { moneySchema } from '../../lib/money.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { AppError } from '../../lib/errors.js';
import { forgetBranding } from '../website/branding.js';

const percent = moneySchema.refine((v) => Number(v) <= 100, 'Must be 0–100 (%)');

const SettingsBody = z.object({
    companyName: z.string().trim().min(1).max(120),
    companyPhone: z.string().trim().max(40).default(''),
    companyEmail: z.string().trim().max(120).default(''),
    companyAddress: z.string().trim().max(300).default(''),
    defaultRatePerMarla: moneySchema,
    defaultCornerPremium: percent,
    defaultParkFacePremium: percent,
    defaultInstallmentType: z.enum(['monthly', 'quarterly', 'semiannual', 'yearly']),
    defaultPlanYears: z.number().int().min(0).max(30),
    receiptPrefix: z.string().trim().max(10).default(''),
    duesRatePerMarla: moneySchema.default('0'),
    duesDueDay: z.number().int().min(1).max(28).default(10),
    /** Printed on dues bills. Left out = unchanged. */
    billNote: z.string().trim().max(600).optional(),
});

const DEFAULTS = {
    id: 1, companyName: 'Your Housing Society', companyPhone: '', companyEmail: '', companyAddress: '',
    defaultRatePerMarla: '0', defaultCornerPremium: '0', defaultParkFacePremium: '0',
};

/** Company details (receipts, statements) and booking-form defaults. One row, id 1. */
export const settingsRouter = Router();
settingsRouter.use(authenticate);

/** Staff get everything (the booking form needs the defaults); customers only the company's name and contact details. */
settingsRouter.get('/', async (req, res) => {
    const me = currentUser(req);
    const settings = await prisma.settings.upsert({ where: { id: 1 }, update: {}, create: DEFAULTS });
    if (me.kind === 'STAFF') {
        res.json(settings);
    } else if (me.permissions.includes('portal:self')) {
        const { companyName, companyPhone, companyEmail, companyAddress } = settings;
        res.json({ companyName, companyPhone, companyEmail, companyAddress });
    } else {
        throw new AppError(403, 'Not allowed');
    }
});

settingsRouter.put('/', requirePermission('settings:manage'), async (req, res) => {
    const body = SettingsBody.parse(req.body);
    const saved = await prisma.settings.upsert({ where: { id: 1 }, update: body, create: { ...DEFAULTS, ...body } });
    forgetBranding(); // the tab title falls back to the company name
    res.json(saved);
});
