import { Router } from 'express';
import { z } from 'zod';
import { dateSchema, moneySchema } from '../../lib/money.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { NomineeBody, PersonRef } from '../customers/person.schema.js';
import { PAYMENT_METHODS } from '../payments/payments.routes.js';
import { bookProperty, cancelSale, cancellationPreview, setNominee, transferProperty, updateSaleTerms } from './sales.service.js';

const percent = moneySchema.refine((v) => Number(v) <= 100, 'Must be 0–100 (%)');

const TermsBody = z.object({
    ratePerMarla: moneySchema,
    cornerCharges: percent.default('0'),
    parkFaceCharges: percent.default('0'),
    downPayment: moneySchema.default('0'),
    installmentType: z.enum(['monthly', 'quarterly', 'semiannual', 'yearly']),
    planYears: z.number().int().min(0).max(30),
    planStartDate: dateSchema,
    possessionDate: dateSchema.nullable().optional(),
    /** A lump-sum price; when given, ratePerMarla and the premiums are ignored. */
    agreedTotal: moneySchema.nullable().optional(),
});

const ReceiptBody = z.object({
    receiptNo: z.string().trim().min(1),
    method: z.enum(PAYMENT_METHODS),
    date: dateSchema.optional(),
});

const BookBody = z.object({
    buyer: PersonRef,
    nominee: NomineeBody.optional(),
    bookingDate: dateSchema,
    terms: TermsBody,
    /** Include if the down payment is received now: it's recorded and posted. */
    downPaymentReceipt: ReceiptBody.optional(),
});

const TransferBody = z.object({
    buyer: PersonRef,
    nominee: NomineeBody.optional(),
    transferDate: dateSchema,
    fee: moneySchema.default('0'),
    feeReceipt: ReceiptBody.optional(),
    notes: z.string().trim().max(1000).optional(),
});

const CancelBody = z.object({
    cancelDate: dateSchema,
    reason: z.string().trim().min(3, 'Enter the reason for cancelling').max(1000),
    deduction: moneySchema.default('0'),
    refund: z.object({ method: z.enum(PAYMENT_METHODS), reference: z.string().trim().max(100).optional() }).optional(),
});

/** Mounted at /api/properties/:propertyId (sale-related actions). */
export const salesRouter = Router({ mergeParams: true });
// Guards go on each route, not router.use(): this router is mounted at /api/properties/:id,
// so a router-level guard would also block GET /api/properties/:id for other roles.
const guard = [authenticate, requirePermission('sales:write')];
const cancelGuard = [authenticate, requirePermission('sales:cancel')];

const pid = (params: unknown) => (params as { propertyId: string }).propertyId;

salesRouter.post('/sale', ...guard, async (req, res) => {
    res.status(201).json(await bookProperty(pid(req.params), BookBody.parse(req.body), currentUser(req).id));
});

salesRouter.put('/sale/terms', ...guard, async (req, res) => {
    res.json(await updateSaleTerms(pid(req.params), TermsBody.parse(req.body)));
});

salesRouter.put('/nominee', ...guard, async (req, res) => {
    res.json(await setNominee(pid(req.params), NomineeBody.parse(req.body)));
});

salesRouter.delete('/nominee', ...guard, async (req, res) => {
    res.json(await setNominee(pid(req.params), null));
});

salesRouter.post('/transfer', ...guard, async (req, res) => {
    res.status(201).json(await transferProperty(pid(req.params), TransferBody.parse(req.body), currentUser(req).id));
});

salesRouter.get('/cancellation/preview', ...cancelGuard, async (req, res) => {
    res.json(await cancellationPreview(pid(req.params)));
});

salesRouter.post('/cancellation', ...cancelGuard, async (req, res) => {
    res.status(201).json(await cancelSale(pid(req.params), CancelBody.parse(req.body), currentUser(req).id));
});
