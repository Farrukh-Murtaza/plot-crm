import type { InstallmentType, PaymentType } from '../../generated/prisma/client.js';
import { Decimal, ZERO, toDateString, type DecimalValue } from '../../lib/money.js';

export const FREQUENCY_MONTHS: Record<InstallmentType, number> = {
    monthly: 1,
    quarterly: 3,
    semiannual: 6,
    yearly: 12,
};

/** Payment types that count towards the plot price (not penalties, fees, other). */
export const PRICE_PAYMENT_TYPES: PaymentType[] = ['booking', 'installment', 'full_payment'];

/**
 * Same formula as the web booking form:
 * effective rate = rate × (1 + corner% + parkFace%)  (premiums only if the plot has the feature)
 * total = size (marla) × effective rate, rounded to whole rupees.
 */
export function computePrice(input: {
    sizeMarla: DecimalValue;
    ratePerMarla: DecimalValue;
    isCorner: boolean;
    cornerPercent: DecimalValue;
    isParkFace: boolean;
    parkFacePercent: DecimalValue;
}) {
    const rate = new Decimal(input.ratePerMarla);
    const pct = (input.isCorner ? new Decimal(input.cornerPercent) : ZERO).plus(input.isParkFace ? new Decimal(input.parkFacePercent) : ZERO);
    const effectiveRate = rate.times(pct.dividedBy(100).plus(1));
    const totalAmount = new Decimal(input.sizeMarla).times(effectiveRate).toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    return { effectiveRate: effectiveRate.toDecimalPlaces(2), totalAmount };
}

/** Whole-rupee installments; the last one absorbs the rounding so the plan sums exactly. */
export function computePlan(input: { totalAmount: Decimal; downPayment: Decimal; installmentType: InstallmentType; planYears: number }) {
    const remaining = Decimal.max(input.totalAmount.minus(input.downPayment), 0);
    const totalInstallments = Math.round(input.planYears * (12 / FREQUENCY_MONTHS[input.installmentType]));
    const installmentAmount = totalInstallments > 0 ? remaining.dividedBy(totalInstallments).toDecimalPlaces(0, Decimal.ROUND_HALF_UP) : ZERO;
    return { remaining, totalInstallments, installmentAmount };
}

/** Adds months in UTC, clamping to month end (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: Date, months: number): Date {
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + months;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(date.getUTCDate(), lastDay)));
}

export type InstallmentStatus = 'paid' | 'partial' | 'overdue' | 'due' | 'upcoming';

/**
 * Installment schedule with status. Money paid beyond the down payment is
 * applied to installments oldest first.
 */
export function buildSchedule(input: {
    planStartDate: Date;
    installmentType: InstallmentType;
    totalInstallments: number;
    installmentAmount: Decimal;
    remaining: Decimal;
    paidTowardsPlan: Decimal;
    today?: Date;
}) {
    const today = toDateString(input.today ?? new Date());
    const freq = FREQUENCY_MONTHS[input.installmentType];
    let pool = input.paidTowardsPlan;

    return Array.from({ length: input.totalInstallments }, (_, i) => {
        const n = i + 1;
        const isLast = n === input.totalInstallments;
        const amount = isLast ? input.remaining.minus(input.installmentAmount.times(n - 1)) : input.installmentAmount;
        const paid = Decimal.min(pool, amount);
        pool = pool.minus(paid);
        const dueDate = toDateString(addMonths(input.planStartDate, freq * n));

        let status: InstallmentStatus;
        if (paid.equals(amount)) status = 'paid';
        else if (paid.gt(0)) status = 'partial';
        else if (dueDate < today) status = 'overdue';
        else if (dueDate === today) status = 'due';
        else status = 'upcoming';
        if (status === 'partial' && dueDate < today) status = 'overdue';

        return { number: n, dueDate, amount, paid, balance: amount.minus(paid), status };
    });
}
