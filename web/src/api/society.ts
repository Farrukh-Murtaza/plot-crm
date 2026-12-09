/**
 * Society management: projects (phases and development works), vendors and
 * bills, and monthly dues. Amounts are decimal strings, as the API sends them.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import { ACCOUNTING_KEY, type Revision } from './accounting';
import { keys } from './queries';
import type { Money } from './types';
import type { PaymentMethod } from '../constants/payment';
import type { PropertyStatus } from '../constants/property';

export type ProjectKind = 'PHASE' | 'DEVELOPMENT_WORK';
export type ProjectStatus = 'PLANNED' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED';

export interface Project {
    id: string;
    name: string;
    kind: ProjectKind;
    status: ProjectStatus;
    description: string | null;
    budget: Money | null;
    startDate: string | null;
    endDate: string | null;
    parentId: string | null;
    /** Bills recorded against it (a phase includes its works). */
    spent: Money;
    paid: Money;
}

export interface ProjectListItem extends Project {
    plotCount: number;
}

export interface Bill {
    id: string;
    date: string;
    billNo: string | null;
    description: string;
    amount: Money;
    paidAmount: Money;
    balance: Money;
    /** void: cancelled (its vouchers reversed); kept for the record and owes nothing. */
    status: 'paid' | 'partial' | 'unpaid' | 'void';
    vendorId: string | null;
    projectId: string | null;
    journalEntryId: string | null;
    vendor: { id: string; name: string } | null;
    project: { id: string; name: string } | null;
    account: { id: string; code: string; name: string };
    payments: { id: string; date: string; amount: Money; method: PaymentMethod; reference: string | null; journalEntryId: string | null }[];
    createdBy: { name: string } | null;
    /** Only on GET /bills/:id. */
    history?: Revision[];
}

export interface ProjectDetail extends Omit<Project, 'spent' | 'paid'> {
    spent: Money;
    paid: Money;
    parent: { id: string; name: string } | null;
    children: Project[];
    plotsByStatus: Partial<Record<PropertyStatus, number>>;
    bills: Bill[];
}

export interface ProjectInput {
    name: string;
    kind: ProjectKind;
    status: ProjectStatus;
    description?: string | null;
    budget?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    parentId?: string | null;
}

export interface Vendor {
    id: string;
    name: string;
    phone: string | null;
    cnicNtn: string | null;
    address: string | null;
    category: string | null;
    notes: string | null;
    isActive: boolean;
    billCount: number;
    billed: Money;
    paid: Money;
    outstanding: Money;
    /** Everything booked against this payee in the ledger (bills, cash book, imported audit rows). */
    booked: Money;
    bookedCount: number;
}

export interface VendorLedgerRow {
    entryId: string;
    entryNo: number;
    date: string;
    description: string;
    memo: string | null;
    reference: string | null;
    checkedAt: string | null;
    account: { id: string; code: string; name: string };
    project: { id: string; name: string } | null;
    amount: Money;
    balance: Money;
}

export interface VendorLedger {
    vendor: Omit<Vendor, 'billCount' | 'billed' | 'paid' | 'outstanding' | 'booked' | 'bookedCount'>;
    total: Money;
    heads: { account: { id: string; code: string; name: string }; amount: Money; count: number }[];
    rows: VendorLedgerRow[];
}

export type VendorInput = Pick<Vendor, 'name' | 'phone' | 'cnicNtn' | 'address' | 'category' | 'notes'> & { isActive?: boolean };

export interface BillInput {
    date: string;
    billNo?: string;
    description: string;
    amount: string;
    vendorId?: string;
    projectId?: string;
    accountId: string;
    payNow?: { method: PaymentMethod; reference?: string };
}

export interface BillFilters {
    vendorId?: string;
    projectId?: string;
    status?: 'paid' | 'unpaid' | 'void';
    from?: string;
    to?: string;
    q?: string;
    page: number;
}

export interface BillPage {
    total: number;
    page: number;
    pageSize: number;
    totals: { amount: Money; balance: Money };
    items: Bill[];
}

export interface DuesPreview {
    period: string;
    ratePerMarla: Money;
    dueDate: string;
    alreadyBilled: boolean;
    plotCount: number;
    total: Money;
}

export interface DuesRun {
    id: string;
    period: string;
    dueDate: string;
    ratePerMarla: Money;
    plotCount: number;
    total: Money;
    createdAt: string;
    createdBy: { name: string } | null;
    journalEntry: { id: string; entryNo: number } | null;
}

export interface DuesMonth {
    id: string;
    period: string;
    dueDate: string;
    amount: Money;
    paid: Money;
    status: 'paid' | 'partial' | 'unpaid';
}

export interface PlotDues {
    propertyId: string;
    billed: Money;
    paid: Money;
    /** Negative = paid in advance. */
    balance: Money;
    unpaidMonths: number;
    oldestUnpaid: string | null;
    months: DuesMonth[];
}

export interface OutstandingDues extends Omit<PlotDues, 'months'> {
    property: { id: string; number: string; block: string; size: string };
    owner: { id: string; name: string; phone: string } | null;
}

const SOCIETY_KEY = ['society'] as const;
const k = {
    projects: [...SOCIETY_KEY, 'projects'] as const,
    project: (id: string) => [...SOCIETY_KEY, 'project', id] as const,
    vendors: [...SOCIETY_KEY, 'vendors'] as const,
    vendorLedger: (id: string, range: object) => [...SOCIETY_KEY, 'vendor-ledger', id, range] as const,
    bills: (f: object) => [...SOCIETY_KEY, 'bills', f] as const,
    duesPreview: (period: string) => [...SOCIETY_KEY, 'dues', 'preview', period] as const,
    duesRuns: [...SOCIETY_KEY, 'dues', 'runs'] as const,
    outstanding: (all: boolean) => [...SOCIETY_KEY, 'dues', 'outstanding', all] as const,
    plotDues: (id: string) => [...SOCIETY_KEY, 'dues', 'plot', id] as const,
};

/** Bills and dues post to the books and change plot and project figures. */
const useInvalidate = () => {
    const qc = useQueryClient();
    return () =>
        Promise.all([
            qc.invalidateQueries({ queryKey: SOCIETY_KEY }),
            qc.invalidateQueries({ queryKey: ACCOUNTING_KEY }),
            qc.invalidateQueries({ queryKey: keys.properties }),
            qc.invalidateQueries({ queryKey: keys.reports }),
        ]);
};

/* --------------------------------- projects -------------------------------- */

export const useProjects = () =>
    useQuery({ queryKey: k.projects, queryFn: () => api.get<ProjectListItem[]>('/projects') });

export const useProject = (id: string | undefined) =>
    useQuery({ queryKey: k.project(id ?? ''), queryFn: () => api.get<ProjectDetail>(`/projects/${id}`), enabled: !!id });

export const useSaveProject = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: ProjectInput }) =>
            id ? api.patch<Project>(`/projects/${id}`, input) : api.post<Project>('/projects', input),
        onSuccess: invalidate,
    });
};

export const useDeleteProject = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (id: string) => api.delete(`/projects/${id}`), onSuccess: invalidate });
};

export const useAssignPlots = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, block, propertyIds }: { id: string; block?: string; propertyIds?: string[] }) =>
            api.post<{ assigned: number }>(`/projects/${id}/properties`, { block, propertyIds }),
        onSuccess: invalidate,
    });
};

/* ----------------------------- vendors and bills ---------------------------- */

export const useVendors = () => useQuery({ queryKey: k.vendors, queryFn: () => api.get<Vendor[]>('/vendors') });

export const useVendorLedger = (id: string | undefined, range: { from?: string; to?: string }) =>
    useQuery({
        queryKey: k.vendorLedger(id ?? '', range),
        queryFn: () => api.get<VendorLedger>(`/vendors/${id}/ledger${qs(range)}`),
        enabled: !!id,
        placeholderData: keepPreviousData,
    });

export const useSaveVendor = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: VendorInput }) =>
            id ? api.patch<Vendor>(`/vendors/${id}`, input) : api.post<Vendor>('/vendors', input),
        onSuccess: invalidate,
    });
};

export const useBills = (filters: BillFilters) =>
    useQuery({
        queryKey: k.bills(filters),
        queryFn: () => api.get<BillPage>(`/bills${qs({ ...filters, pageSize: 50 })}`),
        placeholderData: keepPreviousData,
    });

export const useRecordBill = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (input: BillInput) => api.post<Bill>('/bills', input), onSuccess: invalidate });
};

/** Many expenses at once: all recorded, or none (the error names the row). */
export const useRecordBills = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: (rows: BillInput[]) =>
            api.post<{ recorded: { row: number; id: string; entryNo: number; journalEntryId: string }[] }>('/bills/bulk', { rows }),
        onSuccess: invalidate,
    });
};

export const useBill = (id: string | undefined) =>
    useQuery({ queryKey: [...SOCIETY_KEY, 'bill', id], queryFn: () => api.get<Bill>(`/bills/${id}`), enabled: !!id });

/** Correct a saved expense (edit with history): only what changes, and why. paidBy "credit" = owed to the vendor. */
export interface BillEdit {
    date?: string;
    billNo?: string | null;
    description?: string;
    amount?: string;
    vendorId?: string | null;
    projectId?: string | null;
    accountId?: string;
    paidBy?: PaymentMethod | 'credit';
    reason: string;
}

export const useEditBill = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: ({ id, ...body }: BillEdit & { id: string }) => api.patch<Bill>(`/bills/${id}`, body), onSuccess: invalidate });
};

export const useVoidBill = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, ...body }: { id: string; date?: string; reason: string }) => api.post<Bill>(`/bills/${id}/void`, body),
        onSuccess: invalidate,
    });
};

export const usePayBill = () => {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: ({ id, ...body }: { id: string; date: string; amount: string; method: PaymentMethod; reference?: string }) =>
            api.post<Bill>(`/bills/${id}/payments`, body),
        onSuccess: invalidate,
    });
};

/* ----------------------------------- dues ----------------------------------- */

export const useDuesPreview = (period: string) =>
    useQuery({
        queryKey: k.duesPreview(period),
        queryFn: () => api.get<DuesPreview>(`/dues/preview${qs({ period })}`),
        enabled: /^\d{4}-\d{2}$/.test(period),
        staleTime: 0,
    });

export const useDuesRuns = (enabled = true) => useQuery({ queryKey: k.duesRuns, queryFn: () => api.get<DuesRun[]>('/dues/runs'), enabled });

/**
 * Opens a month's dues bills (PDF, two to an A4 page) in a new tab to print.
 * The tab is opened first, while the click still counts, so pop-up blockers allow it.
 */
export const openDuesBills = async (runId: string, propertyIds?: string[]) => {
    const tab = window.open('', '_blank');
    try {
        const blob = await api.blob(`/dues/runs/${runId}/bills.pdf${qs({ propertyIds: propertyIds?.join(',') })}`);
        const url = URL.createObjectURL(blob);
        if (tab) tab.location.href = url;
        else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000);
    } catch (err) {
        tab?.close();
        throw err;
    }
};

export interface DuesBillsEmailed {
    period: string;
    sent: { propertyId: string; plot: string; owner: string; to: string }[];
    noEmail: { propertyId: string; plot: string; owner: string }[];
    failed: { propertyId: string; plot: string; owner: string; error: string } | null;
}

/** Emails each owner their bill; the server notes it on the plot. */
export const useEmailDuesBills = () =>
    useMutation({ mutationFn: (runId: string) => api.post<DuesBillsEmailed>(`/dues/runs/${runId}/email`, {}) });

export const useRunBilling = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (period: string) => api.post<DuesRun>('/dues/runs', { period }), onSuccess: invalidate });
};

export const useUndoRun = () => {
    const invalidate = useInvalidate();
    return useMutation({ mutationFn: (id: string) => api.post(`/dues/runs/${id}/undo`), onSuccess: invalidate });
};

export const useOutstandingDues = (all = false) =>
    useQuery({ queryKey: k.outstanding(all), queryFn: () => api.get<OutstandingDues[]>(`/dues/outstanding${qs({ all })}`) });

export const usePlotDues = (propertyId: string | undefined) =>
    useQuery({
        queryKey: k.plotDues(propertyId ?? ''),
        queryFn: () => api.get<PlotDues>(`/dues/plots/${propertyId}`),
        enabled: !!propertyId,
    });
