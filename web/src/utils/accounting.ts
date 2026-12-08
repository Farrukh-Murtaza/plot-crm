import type { AccountType, JournalSource, VoucherContext } from '../api/accounting';

/** 1234567.5 → "1,234,567.50"; negatives in brackets, as accountants write them. Whole rupees show no decimals. */
export const formatAmount = (value: string | number) => {
    const n = Number(value);
    const fmt = new Intl.NumberFormat('en-PK', {
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
        maximumFractionDigits: 2,
    }).format(Math.abs(n));
    return n < 0 ? `(${fmt})` : fmt;
};

export const entryNo = (n: number) => `JV-${String(n).padStart(6, '0')}`;

export const SOURCE_LABELS: Record<JournalSource, string> = {
    MANUAL: 'Journal voucher',
    OPENING: 'Opening balance',
    PAYMENT: 'Payment received',
    BILLING: 'Monthly billing',
    TRANSFER: 'Plot transfer',
    CANCELLATION: 'Cancellation',
    EXPENSE: 'Expense / bill',
    DEVELOPMENT: 'Development',
    REVERSAL: 'Reversal',
};

export const TYPE_LABELS: Record<AccountType, string> = {
    ASSET: 'Asset',
    LIABILITY: 'Liability',
    EQUITY: 'Equity',
    REVENUE: 'Revenue',
    EXPENSE: 'Expense',
};

/** First and last day of the current month / Pakistani fiscal year (July–June), as YYYY-MM-DD. */
export const thisMonth = (d = new Date()) => {
    const y = d.getFullYear(), m = d.getMonth();
    const pad = (x: number) => String(x).padStart(2, '0');
    const last = new Date(y, m + 1, 0).getDate();
    return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(last)}` };
};

export const thisFiscalYear = (d = new Date()) => {
    const start = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1;
    return { from: `${start}-07-01`, to: `${start + 1}-06-30`, name: `FY ${start}-${String(start + 1).slice(2)}` };
};

/** "2026-12" → "December 2026" */
export const monthName = (period: string) =>
    new Date(`${period}-01T00:00:00`).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });

/** URL keys for the list a voucher was opened from (see VoucherDetail's Previous / Next). */
const CONTEXT_PARAMS = { accountId: 'account', vendorId: 'vendor', projectId: 'project', sourceType: 'source', from: 'from', to: 'to', unchecked: 'unchecked' } as const;

/** Link to a voucher that remembers the list it was opened from. */
export const voucherHref = (id: string, context: VoucherContext = {}) => {
    const search = new URLSearchParams();
    for (const [key, param] of Object.entries(CONTEXT_PARAMS)) {
        const value = context[key as keyof VoucherContext];
        if (value) search.set(param, String(value));
    }
    const s = search.toString();
    return `/vouchers/${id}${s ? `?${s}` : ''}`;
};

/** Reads the list context back from a voucher's URL. */
export const contextFromSearch = (search: URLSearchParams): VoucherContext => ({
    accountId: search.get('account') || undefined,
    vendorId: search.get('vendor') || undefined,
    projectId: search.get('project') || undefined,
    sourceType: search.get('source') || undefined,
    from: search.get('from') || undefined,
    to: search.get('to') || undefined,
    unchecked: search.get('unchecked') === 'true' || undefined,
});
