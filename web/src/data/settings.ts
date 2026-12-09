import type { AppSettings } from '../types/types';
import { createStore, useStore } from './createStore';
import { api } from '../api/client';
import type { InstallmentType } from '../utils/installments';

export const DEFAULT_SETTINGS: AppSettings = {
    companyName: '',
    companyPhone: '',
    companyEmail: '',
    companyAddress: '',
    defaultRatePerMarla: 0,
    defaultCornerPremium: 10,
    defaultParkFacePremium: 10,
    defaultInstallmentType: 'monthly',
    defaultPlanYears: 1,
    receiptPrefix: 'R',
    duesRatePerMarla: 0,
    duesDueDay: 10,
    billNote: '',
};

// The copy used to live under an older name; it is reloaded from the server at sign-in.
try { localStorage.removeItem('royal-estates:v1:settings'); } catch { /* storage blocked */ }

export const settingsStore = createStore<AppSettings>('plot-crm:v1:settings', () => DEFAULT_SETTINGS);

// merge over the defaults so settings added later never read as undefined
export const useSettings = (): AppSettings => ({ ...DEFAULT_SETTINGS, ...useStore(settingsStore) });
export const getSettings = (): AppSettings => ({ ...DEFAULT_SETTINGS, ...settingsStore.get() });

/** GET/PUT /api/settings: money fields arrive as decimal strings. */
interface ApiSettings {
    companyName: string;
    companyPhone: string;
    companyEmail: string;
    companyAddress: string;
    defaultRatePerMarla: string;
    defaultCornerPremium: string;
    defaultParkFacePremium: string;
    defaultInstallmentType: InstallmentType;
    defaultPlanYears: number;
    receiptPrefix: string;
    duesRatePerMarla: string;
    duesDueDay: number;
    billNote: string;
}

/** Customers only get the company fields; anything missing keeps its default. */
const fromApi = (s: Partial<ApiSettings>): AppSettings => {
    const d = DEFAULT_SETTINGS;
    const n = (v: string | undefined, fallback: number) => (v === undefined ? fallback : Number(v));
    return {
        companyName: s.companyName ?? d.companyName,
        companyPhone: s.companyPhone ?? d.companyPhone,
        companyEmail: s.companyEmail ?? d.companyEmail,
        companyAddress: s.companyAddress ?? d.companyAddress,
        defaultRatePerMarla: n(s.defaultRatePerMarla, d.defaultRatePerMarla),
        defaultCornerPremium: n(s.defaultCornerPremium, d.defaultCornerPremium),
        defaultParkFacePremium: n(s.defaultParkFacePremium, d.defaultParkFacePremium),
        defaultInstallmentType: s.defaultInstallmentType ?? d.defaultInstallmentType,
        defaultPlanYears: s.defaultPlanYears ?? d.defaultPlanYears,
        receiptPrefix: s.receiptPrefix ?? d.receiptPrefix,
        duesRatePerMarla: n(s.duesRatePerMarla, d.duesRatePerMarla),
        duesDueDay: s.duesDueDay ?? d.duesDueDay,
        billNote: s.billNote ?? d.billNote,
    };
};

/**
 * The server holds the settings; this browser keeps a copy so forms can read
 * them instantly. Called after sign-in.
 */
export const loadSettings = async () => settingsStore.set(fromApi(await api.get<ApiSettings>('/settings')));

export const saveSettings = async (settings: AppSettings) => {
    const saved = await api.put<ApiSettings>('/settings', {
        ...settings,
        defaultRatePerMarla: String(settings.defaultRatePerMarla),
        defaultCornerPremium: String(settings.defaultCornerPremium),
        defaultParkFacePremium: String(settings.defaultParkFacePremium),
        duesRatePerMarla: String(settings.duesRatePerMarla),
    });
    settingsStore.set(fromApi(saved));
};

/** Puts the defaults back but keeps the company's own name, contact details and bill instructions. */
export const resetSettings = () => {
    const { companyName, companyPhone, companyEmail, companyAddress, billNote } = getSettings();
    return saveSettings({ ...DEFAULT_SETTINGS, companyName, companyPhone, companyEmail, companyAddress, billNote });
};
