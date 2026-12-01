/**
 * Accounting data: chart of accounts, ledgers, vouchers, statements and
 * fiscal periods. Amounts are decimal strings, as the API sends them.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import type { Money, Page } from './types';

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'REVENUE' | 'EXPENSE';
export type JournalSource = 'MANUAL' | 'OPENING' | 'PAYMENT' | 'BILLING' | 'TRANSFER' | 'CANCELLATION' | 'EXPENSE' | 'DEVELOPMENT' | 'REVERSAL';

export interface ApiAccount {
    id: string;
    code: string;
    name: string;
    type: AccountType;
    normalBalance: 'DEBIT' | 'CREDIT';
    isGroup: boolean;
    isSystem: boolean;
    isActive: boolean;
    description: string | null;
    parentId: string | null;
    /** On the account's normal side; groups include their sub-accounts. */
    balance: Money;
}

export interface LedgerRow {
    entryId: string;
    entryNo: number;
    date: string;
    description: string;
    reference: string | null;
    sourceType: JournalSource;
    debit: Money;
    credit: Money;
    balance: Money;
}

export interface Ledger {
    account: ApiAccount;
    openingBalance: Money;
    closingBalance: Money;
    rows: LedgerRow[];
}

export interface JournalLine {
    id: string;
    lineNo: number;
    debit: Money;
    credit: Money;
    memo: string | null;
    account: { id: string; code: string; name: string };
    person: { id: string; name: string } | null;
    property: { id: string; number: string; block: string } | null;
}

export interface JournalEntry {
    id: string;
    entryNo: number;
    date: string;
    description: string;
    reference: string | null;
    sourceType: JournalSource;
    sourceId: string | null;
    status: 'POSTED' | 'REVERSED';
    reversalOf: { id: string; entryNo: number } | null;
    reversedBy: { id: string; entryNo: number } | null;
    createdByName: string | null;
    createdAt: string;
    lines: JournalLine[];
}

export interface VoucherInput {
    date: string;
    description: string;
    reference?: string;
    sourceType: 'MANUAL' | 'OPENING';
    lines: { accountId: string; debit?: string; credit?: string; memo?: string }[];
}

export interface TrialBalance {
    asOf: string | null;
    rows: { id: string; code: string; name: string; type: AccountType; debit: Money; credit: Money }[];
    totalDebit: Money;
    totalCredit: Money;
    isBalanced: boolean;
}

export interface StatementRow {
    id: string;
    code: string;
    name: string;
    isGroup: boolean;
    depth: number;
    amount: Money;
}

export interface StatementSection {
    rows: StatementRow[];
    total: Money;
}

export interface IncomeStatement {
    from: string | null;
    to: string | null;
    revenue: StatementSection;
    expenses: StatementSection;
    netProfit: Money;
}

export interface BalanceSheet {
    asOf: string | null;
    assets: StatementSection;
    liabilities: StatementSection;
    equity: StatementSection & { profitToDate: Money };
    totalLiabilitiesAndEquity: Money;
    isBalanced: boolean;
}

export interface FiscalPeriod {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    status: 'OPEN' | 'CLOSED';
    closedAt: string | null;
}

/** Everything under this key changes whenever anything is posted. */
export const ACCOUNTING_KEY = ['accounting'] as const;
const k = {
    accounts: (includeInactive: boolean) => [...ACCOUNTING_KEY, 'accounts', includeInactive] as const,
    ledger: (id: string, range: object) => [...ACCOUNTING_KEY, 'ledger', id, range] as const,
    vouchers: (params: object) => [...ACCOUNTING_KEY, 'vouchers', params] as const,
    voucher: (id: string) => [...ACCOUNTING_KEY, 'voucher', id] as const,
    report: (name: string, params: object) => [...ACCOUNTING_KEY, 'report', name, params] as const,
    periods: [...ACCOUNTING_KEY, 'periods'] as const,
};

const useInvalidateAccounting = () => {
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: ACCOUNTING_KEY });
};

/* --------------------------------- accounts -------------------------------- */

export const useAccounts = (includeInactive = false) =>
    useQuery({
        queryKey: k.accounts(includeInactive),
        queryFn: () => api.get<ApiAccount[]>(`/accounts${qs({ view: 'flat', includeInactive })}`),
    });

export const useCreateAccount = () => {
    const invalidate = useInvalidateAccounting();
    return useMutation({
        mutationFn: (input: { code: string; name: string; parentId: string; isGroup: boolean; description?: string }) =>
            api.post<ApiAccount>('/accounts', input),
        onSuccess: invalidate,
    });
};

export const useUpdateAccount = () => {
    const invalidate = useInvalidateAccounting();
    return useMutation({
        mutationFn: ({ id, ...input }: { id: string; name?: string; description?: string | null; isActive?: boolean }) =>
            api.patch<ApiAccount>(`/accounts/${id}`, input),
        onSuccess: invalidate,
    });
};

export const useLedger = (id: string | undefined, range: { from?: string; to?: string }) =>
    useQuery({
        queryKey: k.ledger(id ?? '', range),
        queryFn: () => api.get<Ledger>(`/accounts/${id}/ledger${qs(range)}`),
        enabled: !!id,
        placeholderData: keepPreviousData,
    });

/* --------------------------------- vouchers -------------------------------- */

export interface VoucherFilters {
    q?: string;
    sourceType?: string;
    from?: string;
    to?: string;
    page: number;
}

export const useVouchers = (params: VoucherFilters) =>
    useQuery({
        queryKey: k.vouchers(params),
        queryFn: () => api.get<Page<JournalEntry>>(`/journal-entries${qs({ ...params, pageSize: 50 })}`),
        placeholderData: keepPreviousData,
    });

export const useVoucher = (id: string | undefined) =>
    useQuery({
        queryKey: k.voucher(id ?? ''),
        queryFn: () => api.get<JournalEntry>(`/journal-entries/${id}`),
        enabled: !!id,
    });

export const usePostVoucher = () => {
    const invalidate = useInvalidateAccounting();
    return useMutation({
        mutationFn: (input: VoucherInput) => api.post<JournalEntry>('/journal-entries', input),
        onSuccess: invalidate,
    });
};

export const useReverseVoucher = () => {
    const invalidate = useInvalidateAccounting();
    return useMutation({
        mutationFn: ({ id, ...body }: { id: string; date: string; reason: string }) =>
            api.post<JournalEntry>(`/journal-entries/${id}/reverse`, body),
        onSuccess: invalidate,
    });
};

/* -------------------------------- statements ------------------------------- */

export const useTrialBalance = (asOf?: string) =>
    useQuery({
        queryKey: k.report('trial-balance', { asOf }),
        queryFn: () => api.get<TrialBalance>(`/reports/trial-balance${qs({ asOf })}`),
        placeholderData: keepPreviousData,
    });

export const useIncomeStatement = (range: { from?: string; to?: string }) =>
    useQuery({
        queryKey: k.report('income-statement', range),
        queryFn: () => api.get<IncomeStatement>(`/reports/income-statement${qs(range)}`),
        placeholderData: keepPreviousData,
    });

export const useBalanceSheet = (asOf?: string) =>
    useQuery({
        queryKey: k.report('balance-sheet', { asOf }),
        queryFn: () => api.get<BalanceSheet>(`/reports/balance-sheet${qs({ asOf })}`),
        placeholderData: keepPreviousData,
    });

/* ------------------------------ fiscal periods ----------------------------- */

export const usePeriods = () =>
    useQuery({ queryKey: k.periods, queryFn: () => api.get<FiscalPeriod[]>('/fiscal-periods') });

export const usePeriodAction = () => {
    const invalidate = useInvalidateAccounting();
    return useMutation({
        mutationFn: (
            a:
                | { action: 'create'; name: string; startDate: string; endDate: string }
                | { action: 'close' | 'reopen' | 'delete'; id: string },
        ) => {
            if (a.action === 'create') return api.post('/fiscal-periods', { name: a.name, startDate: a.startDate, endDate: a.endDate });
            if (a.action === 'delete') return api.delete(`/fiscal-periods/${a.id}`);
            return api.post(`/fiscal-periods/${a.id}/${a.action}`);
        },
        onSuccess: invalidate,
    });
};
