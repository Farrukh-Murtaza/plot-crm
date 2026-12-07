import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client';
import type { SavedReport } from '../types/types';

/** Saved report layouts live on the server, shared by all staff. */
const KEY = ['saved-reports'] as const;
/** Where this browser kept them before they moved to the server. */
const OLD_KEY = 'royal-estates:v1:reports';

type Draft = Omit<SavedReport, 'id' | 'createdAt'> & Partial<Pick<SavedReport, 'id' | 'createdAt'>>;
const body = ({ name, type, from, to, propertyStatus }: Draft) => ({ name, type, from: from || undefined, to: to || undefined, propertyStatus });

/** Copies reports this browser saved before (other than the four starters) to the server, once. */
async function moveLocalReports() {
    let local: SavedReport[] = [];
    try { local = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]'); } catch { /* unreadable: nothing to move */ }
    const own = Array.isArray(local) ? local.filter((r) => r && r.name && !/^report-[1-4]$/.test(r.id)) : [];
    for (const r of own) await api.post('/saved-reports', body(r));
    localStorage.removeItem(OLD_KEY);
    return own.length;
}

export const useSavedReports = (): SavedReport[] => {
    const qc = useQueryClient();
    const { data = [] } = useQuery({ queryKey: KEY, queryFn: () => api.get<SavedReport[]>('/saved-reports') });
    useEffect(() => {
        if (localStorage.getItem(OLD_KEY) === null) return;
        moveLocalReports().then((n) => { if (n) qc.invalidateQueries({ queryKey: KEY }); }).catch(() => { /* try again next time */ });
    }, [qc]);
    return data;
};

/** Create (no id) or update (has id). */
export const useSaveReport = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (report: Draft) =>
            report.id ? api.put<SavedReport>(`/saved-reports/${report.id}`, body(report)) : api.post<SavedReport>('/saved-reports', body(report)),
        onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    });
};

export const useDeleteReport = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.delete(`/saved-reports/${id}`),
        onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
    });
};
