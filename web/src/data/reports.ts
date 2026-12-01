import type { SavedReport } from '../types/types';
import { createStore, useStore } from './createStore';

const today = () => new Date().toISOString().slice(0, 10);

const seed = (): SavedReport[] => [
    { id: 'report-1', name: 'All payments received', type: 'payments', createdAt: today() },
    { id: 'report-2', name: 'Property inventory', type: 'inventory', propertyStatus: 'all', createdAt: today() },
    { id: 'report-3', name: 'Customer balances', type: 'customers', createdAt: today() },
    { id: 'report-4', name: 'Installments due', type: 'installments', createdAt: today() },
];

export const reportsStore = createStore<SavedReport[]>('royal-estates:v1:reports', seed);

export const useSavedReports = (): SavedReport[] => useStore(reportsStore);

/** Create (no id) or update (has id). */
export const saveReport = (report: Omit<SavedReport, 'id' | 'createdAt'> & Partial<Pick<SavedReport, 'id' | 'createdAt'>>): SavedReport => {
    const saved: SavedReport = { ...report, id: report.id ?? crypto.randomUUID(), createdAt: report.createdAt ?? today() };
    reportsStore.set((prev) =>
        prev.some((r) => r.id === saved.id) ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev]
    );
    return saved;
};

export const deleteReport = (id: string) => reportsStore.set((prev) => prev.filter((r) => r.id !== id));
