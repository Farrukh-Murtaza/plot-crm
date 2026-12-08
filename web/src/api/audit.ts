import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, qs } from './client';

export interface AuditEntry {
    id: string;
    at: string;
    userId: string | null;
    userName: string;
    action: string;
    entity: string;
    entityId: string | null;
    summary: string;
    method: string;
    path: string;
    details: unknown;
}

export interface AuditPage {
    total: number;
    page: number;
    pageSize: number;
    items: AuditEntry[];
    entities: string[];
}

export const useAuditLog = (params: { who?: 'staff' | 'customers'; q?: string; entity?: string; from?: string; to?: string; page: number }) =>
    useQuery({
        queryKey: ['audit-logs', params],
        queryFn: () => api.get<AuditPage>(`/audit-logs${qs({ ...params, pageSize: 50 })}`),
        placeholderData: keepPreviousData,
    });
