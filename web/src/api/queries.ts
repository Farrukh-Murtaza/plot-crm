/**
 * React Query hooks: the only place pages get server data from.
 * Reads are cached by key; every write invalidates the keys it affects, so
 * lists, detail pages and the dashboard refresh themselves.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewPayment, Person } from '../types/types';
import { api, qs } from './client';
import { ACCOUNTING_KEY, type Revision } from './accounting';

/** Dues figures (society.ts) change with every payment; kept here to avoid an import cycle. */
const SOCIETY_KEY = ['society'] as const;
import { fromDetail, fromListItem, fromPortfolioItem, toPerson, toPersonInput } from './mappers';
import type {
    ApiCustomerListItem,
    ApiDocument,
    ApiNote,
    ApiOverview,
    ApiPayment,
    ApiPerson,
    ApiPortfolioItem,
    ApiPropertyDetail,
    ApiPropertyListItem,
    ApiReceipt,
    BookingInput,
    CancelInput,
    CancellationPreview,
    NomineeInput,
    Page,
    PlotRef,
    SaleTerms,
    TransferInput,
} from './types';

export const keys = {
    properties: ['properties'] as const,
    property: (id: string) => ['properties', 'detail', id] as const,
    customers: ['customers'] as const,
    customerList: (params: object) => ['customers', 'list', params] as const,
    customer: (id: string) => ['customers', 'detail', id] as const,
    reports: ['reports'] as const,
};

/** Data that changes whenever money or ownership changes. */
const useInvalidateBusinessData = () => {
    const qc = useQueryClient();
    return () =>
        Promise.all([
            qc.invalidateQueries({ queryKey: keys.properties }),
            qc.invalidateQueries({ queryKey: keys.customers }),
            qc.invalidateQueries({ queryKey: keys.reports }),
            // Payments, sales, transfers and cancellations all post to the books.
            qc.invalidateQueries({ queryKey: ACCOUNTING_KEY }),
            qc.invalidateQueries({ queryKey: SOCIETY_KEY }),
            qc.invalidateQueries({ queryKey: ['payments'] }),
        ]);
};

/* -------------------------------- properties ------------------------------- */

/**
 * Every plot (the API's max page is 500). The plots page filters these in the
 * browser so status counts and search stay instant; a society has a few
 * hundred plots, so this is one small request.
 */
export const usePropertyList = () =>
    useQuery({
        queryKey: [...keys.properties, 'list'],
        queryFn: async () => (await api.get<Page<ApiPropertyListItem>>('/properties?pageSize=500')).items.map(fromListItem),
    });

export const usePropertyDetail = (id: string | undefined) =>
    useQuery({
        queryKey: keys.property(id ?? ''),
        queryFn: async () => fromDetail(await api.get<ApiPropertyDetail>(`/properties/${id}`)),
        enabled: !!id,
    });

export const useBookProperty = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ propertyId, input }: { propertyId: string; input: BookingInput }) =>
            api.post<ApiPropertyDetail>(`/properties/${propertyId}/sale`, input),
        onSuccess: invalidate,
    });
};

export const useUpdateSaleTerms = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ propertyId, terms }: { propertyId: string; terms: SaleTerms }) =>
            api.put<ApiPropertyDetail>(`/properties/${propertyId}/sale/terms`, terms),
        onSuccess: invalidate,
    });
};

/** Saves owner details, then sets or removes the nominee. */
export const useSaveOwner = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: async (input: { propertyId: string; owner: Person; nominee: NomineeInput | null; hadNominee: boolean }) => {
            if (input.owner.id) await api.patch(`/customers/${input.owner.id}`, toPersonInput(input.owner));
            if (input.nominee) await api.put(`/properties/${input.propertyId}/nominee`, input.nominee);
            else if (input.hadNominee) await api.delete(`/properties/${input.propertyId}/nominee`);
        },
        onSuccess: invalidate,
    });
};

export const useAddPayment = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ propertyId, payment }: { propertyId: string; payment: NewPayment }) =>
            api.post<ApiPayment>(`/properties/${propertyId}/payments`, {
                ...payment,
                notes: payment.notes || undefined,
            }),
        onSuccess: invalidate,
    });
};

export interface BulkPaymentRow {
    propertyId: string;
    date: string;
    amount: string;
    receiptNo: string;
    type: string;
    method: string;
    description?: string;
    notes?: string;
}

/** The day's collections: each row a received payment on a plot. All or nothing. */
export const useRecordBulkPayments = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: (rows: BulkPaymentRow[]) =>
            api.post<{ posted: { row: number; id: string; receiptNo: string }[] }>('/payments/bulk', { rows }),
        onSuccess: invalidate,
    });
};

export const useConfirmPayment = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: (paymentId: string) => api.post<ApiPayment>(`/payments/${paymentId}/confirm`),
        onSuccess: invalidate,
    });
};

/** A received cheque cleared at the bank: moves it from Cheques in Hand to the bank. */
export const useClearCheque = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ id, date }: { id: string; date?: string }) => api.post<ApiPayment>(`/payments/${id}/clear`, { date }),
        onSuccess: invalidate,
    });
};

/** Void a payment (or mark a cheque bounced): the server reverses its ledger entries. */
export const useVoidPayment = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ id, ...body }: { id: string; reason: string; date?: string; bounced?: boolean }) => api.post<ApiPayment>(`/payments/${id}/void`, body),
        onSuccess: invalidate,
    });
};

/** Correct a saved payment (edit with history). Send only the fields that change, plus the reason. */
export interface PaymentEdit {
    date?: string;
    amount?: string;
    type?: string;
    method?: string;
    receiptNo?: string;
    description?: string;
    notes?: string | null;
    reason: string;
}

export const useEditPayment = () => {
    const invalidate = useInvalidateBusinessData();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, ...body }: PaymentEdit & { id: string }) => api.patch<ApiPayment>(`/payments/${id}`, body),
        onSuccess: (_p, v) => {
            void qc.invalidateQueries({ queryKey: ['payment-history', v.id] });
            void qc.invalidateQueries({ queryKey: ['receipt'] });
            return invalidate();
        },
    });
};

export const usePaymentHistory = (id: string | undefined, enabled = true) =>
    useQuery({ queryKey: ['payment-history', id], queryFn: () => api.get<Revision[]>(`/payments/${id}/history`), enabled: !!id && enabled });

export interface UnclearedCheque extends ApiPayment {
    person: { id: string; name: string } | null;
    property: { id: string; number: string; block: string };
}

export const useUnclearedCheques = (enabled = true) =>
    useQuery({ queryKey: ['payments', 'uncleared-cheques'], queryFn: () => api.get<UnclearedCheque[]>('/payments/uncleared-cheques'), enabled });

export const useAddNote = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ propertyId, content }: { propertyId: string; content: string }) =>
            api.post<ApiNote>(`/properties/${propertyId}/notes`, { content }),
        onSuccess: (_note, { propertyId }) => qc.invalidateQueries({ queryKey: keys.property(propertyId) }),
    });
};

export const useTransferProperty = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ propertyId, input }: { propertyId: string; input: TransferInput }) =>
            api.post<ApiPropertyDetail>(`/properties/${propertyId}/transfer`, input),
        onSuccess: invalidate,
    });
};

/** Owner's paid balance etc., for the cancel form. Always fresh: it's money. */
export const useCancellationPreview = (propertyId: string, enabled: boolean) =>
    useQuery({
        queryKey: [...keys.property(propertyId), 'cancellation-preview'],
        queryFn: () => api.get<CancellationPreview>(`/properties/${propertyId}/cancellation/preview`),
        enabled,
        staleTime: 0,
    });

export const useCancelSale = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ propertyId, input }: { propertyId: string; input: CancelInput }) =>
            api.post<ApiPropertyDetail>(`/properties/${propertyId}/cancellation`, input),
        onSuccess: invalidate,
    });
};

/* -------------------------------- documents -------------------------------- */

export const useUploadDocument = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ propertyId, file, name, type, share }: { propertyId: string; file: File; name: string; type: string; share?: boolean }) =>
            api.upload<ApiDocument>(`/properties/${propertyId}/documents${qs({ name, type, share: share || undefined })}`, file),
        onSuccess: (_doc, { propertyId }) => qc.invalidateQueries({ queryKey: keys.property(propertyId) }),
    });
};

/** Share a document with the plot's owner in the portal, or stop sharing it. */
export const useShareDocument = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, sharedWithOwner }: { id: string; propertyId: string; sharedWithOwner: boolean }) =>
            api.patch<ApiDocument>(`/documents/${id}`, { sharedWithOwner }),
        onSuccess: (_d, { propertyId }) => qc.invalidateQueries({ queryKey: keys.property(propertyId) }),
    });
};

export const useDeleteDocument = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id }: { id: string; propertyId: string }) => api.delete(`/documents/${id}`),
        onSuccess: (_r, { propertyId }) => qc.invalidateQueries({ queryKey: keys.property(propertyId) }),
    });
};

/** The file of a document, as a Blob (the API needs the access token, so no plain links). */
export const fetchDocumentFile = (id: string) => api.blob(`/documents/${id}/file`);

/* --------------------------------- receipts -------------------------------- */

/** Staff use /payments/:id/receipt; a customer can only open their own via /me. */
export const useReceipt = (paymentId: string | undefined, asCustomer: boolean) =>
    useQuery({
        queryKey: ['receipt', asCustomer ? 'me' : 'staff', paymentId],
        queryFn: () => api.get<ApiReceipt>(`${asCustomer ? '/me' : ''}/payments/${paymentId}/receipt`),
        enabled: !!paymentId,
    });

/* ------------------------------- payment slips ------------------------------ */

/** Saves a blob as a file, e.g. a slip PDF fetched with the login token. */
export const saveBlob = (blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const slipFileName = (receiptNo: string) => `Payment-slip-${receiptNo.replace(/[^\w-]/g, '_')}.pdf`;

/** Staff use /payments/:id/slip; a customer their own via /me. */
export const downloadSlip = async (payment: { id: string; receiptNo: string }, asCustomer = false) =>
    saveBlob(await api.blob(`${asCustomer ? '/me' : ''}/payments/${payment.id}/slip?download=1`), slipFileName(payment.receiptNo));

/** Emails the slip; the server notes it on the plot. */
export const useEmailSlip = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ paymentId, to }: { paymentId: string; propertyId: string; to?: string }) =>
            api.post<{ to: string; delivered: 'smtp' | 'outbox'; file?: string }>(`/payments/${paymentId}/slip/email`, { to }),
        onSuccess: (_r, { propertyId }) => qc.invalidateQueries({ queryKey: keys.property(propertyId) }),
    });
};

/* -------------------------------- customers -------------------------------- */

export interface CustomerRow extends Person {
    id: string;
    propertiesOwned: PlotRef[];
    nomineeOn: PlotRef[];
    missing: string[];
}

export const useCustomerList = (params: { q?: string; status?: string; missing?: boolean; page?: number }) =>
    useQuery({
        queryKey: keys.customerList(params),
        queryFn: async () => {
            const page = await api.get<Page<ApiCustomerListItem>>(`/customers${qs({ ...params, pageSize: 50 })}`);
            return {
                ...page,
                items: page.items.map((c): CustomerRow => ({
                    ...toPerson(c),
                    id: c.id,
                    propertiesOwned: c.propertiesOwned,
                    nomineeOn: c.nomineeOn,
                    missing: c.missing ?? [],
                })),
            };
        },
        placeholderData: keepPreviousData,
    });

export interface DuplicateGroup {
    reason: string;
    people: {
        id: string; title: string; name: string; cnic: string; phone: string; fatherHusbandName: string; address: string;
        createdAt: string; plots: PlotRef[]; payments: number; missing: string[];
    }[];
}

export const useDuplicateCustomers = () =>
    useQuery({ queryKey: [...keys.customers, 'duplicates'], queryFn: () => api.get<DuplicateGroup[]>('/customers/duplicates') });

/** Keeps `keepId` and folds `fromId` into it (plots, payments and balances move over). */
export const useMergeCustomers = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: ({ keepId, fromId }: { keepId: string; fromId: string }) => api.post(`/customers/${keepId}/merge`, { fromId }),
        onSuccess: invalidate,
    });
};

export const useSaveCustomer = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: async (person: Person) =>
            toPerson(
                person.id
                    ? await api.patch<ApiPerson>(`/customers/${person.id}`, toPersonInput(person))
                    : await api.post<ApiPerson>('/customers', toPersonInput(person)),
            ),
        onSuccess: invalidate,
    });
};

export const useDeleteCustomer = () => {
    const invalidate = useInvalidateBusinessData();
    return useMutation({
        mutationFn: (id: string) => api.delete(`/customers/${id}`),
        onSuccess: invalidate,
    });
};

/** For the buyer picker: search existing customers by name, CNIC or phone. */
export const searchCustomers = async (q: string) =>
    (await api.get<Page<ApiCustomerListItem>>(`/customers${qs({ q, pageSize: 10 })}`)).items.map(toPerson);

/* --------------------------------- reports --------------------------------- */

export const useOverview = (enabled = true) =>
    useQuery({
        queryKey: [...keys.reports, 'overview'],
        queryFn: () => api.get<ApiOverview>('/reports/overview'),
        enabled,
    });

export const usePortfolio = () =>
    useQuery({
        queryKey: [...keys.reports, 'portfolio'],
        queryFn: async () => (await api.get<ApiPortfolioItem[]>('/reports/portfolio')).map(fromPortfolioItem),
    });
