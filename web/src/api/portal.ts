/**
 * Customer portal (/api/me), account statements, and login management.
 * Amounts are decimal strings, as the API sends them.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs, type Role } from './client';
import type { ApiPayment, ApiPerson, ApiPropertyDetail, ApiSummary, Money, PlotRef } from './types';
import type { PlotDues } from './society';
import type { Permission } from '../auth/AuthContext';
import type { PropertyStatus } from '../constants/property';

/* ---------------------------------- portal ---------------------------------- */

export interface MyPlot extends PlotRef {
    size: string;
    status: PropertyStatus;
    registeredAt: string;
    summary: Omit<ApiSummary, 'schedule'>;
    dues: { balance: Money; unpaidMonths: number; oldestUnpaid: string | null } | null;
}

export type MyPayment = Pick<ApiPayment, 'id' | 'date' | 'description' | 'receiptNo' | 'amount' | 'type' | 'status' | 'method'> & {
    canViewReceipt: boolean;
    cancelled: boolean;
};

export interface SharedDocument {
    id: string;
    name: string;
    type: string;
    mimeType: string | null;
    size: number | null;
    uploadedAt: string;
}

export interface MyPlotDetail extends Omit<ApiPropertyDetail, 'payments' | 'documents'> {
    payments: MyPayment[];
    dues: PlotDues | null;
    documents: SharedDocument[];
}

const ME = ['me'] as const;

export const useMyPlots = () => useQuery({ queryKey: [...ME, 'properties'], queryFn: () => api.get<MyPlot[]>('/me/properties') });

export const useMyPlot = (id: string | undefined) =>
    useQuery({ queryKey: [...ME, 'property', id], queryFn: () => api.get<MyPlotDetail>(`/me/properties/${id}`), enabled: !!id });

export const useMyPayments = () =>
    useQuery({
        queryKey: [...ME, 'payments'],
        queryFn: () => api.get<(MyPayment & { property: PlotRef })[]>('/me/payments'),
    });

export const useMyProfile = () => useQuery({ queryKey: [...ME, 'profile'], queryFn: () => api.get<ApiPerson>('/me/profile') });

export const fetchMyDocument = (id: string) => api.blob(`/me/documents/${id}/file`);

/* -------------------------------- statements -------------------------------- */

export interface StatementPayment {
    id: string;
    date: string;
    receiptNo: string;
    description: string;
    type: string;
    method: string;
    status: 'paid' | 'pending' | 'overdue';
    amount: Money;
    runningTotal: Money;
    /** Portal only: this customer made it (earlier owners' payments count toward the plot too). */
    mine?: boolean;
}

export interface Statement {
    generatedAt: string;
    company: { name: string; phone: string; email: string; address: string } | null;
    property: { id: string; number: string; block: string; street: string; size: string; status: PropertyStatus; isCorner: boolean; isParkFace: boolean; project: string | null };
    owner: {
        title: string; name: string; cnic: string; fatherHusband: 'father' | 'husband'; fatherHusbandName: string;
        phone: string; address: string; registeredAt: string;
    } | null;
    terms: {
        totalAmount: Money; ratePerMarla: Money; downPayment: Money; bookingDate: string | null; possessionDate: string | null;
        plan: { installmentType: string; planYears: number; totalInstallments: number; installmentAmount: Money; planStartDate: string } | null;
    } | null;
    summary: ApiSummary;
    pricePayments: StatementPayment[];
    otherPayments: Omit<StatementPayment, 'runningTotal' | 'method' | 'status' | 'mine'>[];
    dues: PlotDues | null;
}

/** Staff use /properties/:id/statement; a customer only their own plot's via /me. */
export const useStatement = (propertyId: string | undefined, asCustomer: boolean) =>
    useQuery({
        queryKey: ['statement', asCustomer ? 'me' : 'staff', propertyId],
        queryFn: () => api.get<Statement>(`${asCustomer ? '/me' : ''}/properties/${propertyId}/statement`),
        enabled: !!propertyId,
    });

/* ---------------------------------- logins ---------------------------------- */

export interface Login {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    role: Role;
    roleId: string;
    roleName: string;
    isAdmin: boolean;
    personId: string | null;
    isActive: boolean;
    mustChangePassword: boolean;
    lockedUntil: string | null;
    lastLoginAt: string | null;
    createdAt: string;
}

const LOGINS = ['logins'] as const;

export const useLogins = (filter: { kind?: Role; personId?: string } = {}, enabled = true) =>
    useQuery({ queryKey: [...LOGINS, filter], queryFn: () => api.get<Login[]>(`/users${qs(filter)}`), enabled });

const useInvalidateLogins = () => {
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: LOGINS });
};

/** Creates a login. With no password given, the server makes a temporary one and returns it once. */
export const useCreateLogin = () => {
    const invalidate = useInvalidateLogins();
    return useMutation({
        mutationFn: (input: { name: string; email?: string; phone?: string; roleId?: string; personId?: string }) =>
            api.post<Login & { temporaryPassword?: string }>('/users', input),
        onSuccess: invalidate,
    });
};

export const useUpdateLogin = () => {
    const invalidate = useInvalidateLogins();
    return useMutation({
        mutationFn: ({ id, ...input }: { id: string; name?: string; email?: string | null; phone?: string | null; roleId?: string; isActive?: boolean }) =>
            api.patch<Login>(`/users/${id}`, input),
        onSuccess: invalidate,
    });
};

export const useResetLoginPassword = () => {
    const invalidate = useInvalidateLogins();
    return useMutation({
        mutationFn: (id: string) => api.post<{ temporaryPassword: string }>(`/users/${id}/reset-password`),
        onSuccess: invalidate,
    });
};

/* ----------------------------------- roles ---------------------------------- */

export interface RoleInfo {
    id: string;
    key: string | null;
    name: string;
    description: string | null;
    kind: Role;
    isSystem: boolean;
    /** Admin and Customer can't be changed. */
    locked: boolean;
    permissions: Permission[];
    users: number;
}

export interface PermissionGroup {
    key: string;
    label: string;
    permissions: { key: Permission; label: string; help: string }[];
}

const ROLES = ['roles'] as const;

export const useRoles = (enabled = true) => useQuery({ queryKey: ROLES, queryFn: () => api.get<RoleInfo[]>('/roles'), enabled });

export const usePermissionCatalogue = () =>
    useQuery({ queryKey: [...ROLES, 'catalogue'], queryFn: () => api.get<PermissionGroup[]>('/roles/catalogue'), staleTime: Infinity });

type RoleInput = { name: string; description?: string | null; permissions: Permission[] };

const useInvalidateRoles = () => {
    const qc = useQueryClient();
    return () => Promise.all([qc.invalidateQueries({ queryKey: ROLES }), qc.invalidateQueries({ queryKey: LOGINS })]);
};

export const useSaveRole = () => {
    const invalidate = useInvalidateRoles();
    return useMutation({
        mutationFn: ({ id, ...input }: RoleInput & { id?: string }) => (id ? api.patch<RoleInfo>(`/roles/${id}`, input) : api.post<RoleInfo>('/roles', input)),
        onSuccess: invalidate,
    });
};

export const useDeleteRole = () => {
    const invalidate = useInvalidateRoles();
    return useMutation({ mutationFn: (id: string) => api.delete(`/roles/${id}`), onSuccess: invalidate });
};
