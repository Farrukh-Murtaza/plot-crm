import type { AppSettings } from '../types/types';
import { createStore, useStore } from './createStore';
import { api } from '../api/client';
import type { InstallmentType } from '../utils/installments';

export const DEFAULT_SETTINGS: AppSettings = {
    companyName: 'Royal Estates',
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
};

export const settingsStore = createStore<AppSettings>('royal-estates:v1:settings', () => DEFAULT_SETTINGS);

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
}

const fromApi = (s: ApiSettings): AppSettings => ({
    companyName: s.companyName,
    companyPhone: s.companyPhone,
    companyEmail: s.companyEmail,
    companyAddress: s.companyAddress,
    defaultRatePerMarla: Number(s.defaultRatePerMarla),
    defaultCornerPremium: Number(s.defaultCornerPremium),
    defaultParkFacePremium: Number(s.defaultParkFacePremium),
    defaultInstallmentType: s.defaultInstallmentType,
    defaultPlanYears: s.defaultPlanYears,
    receiptPrefix: s.receiptPrefix,
    duesRatePerMarla: Number(s.duesRatePerMarla ?? 0),
    duesDueDay: s.duesDueDay ?? 10,
});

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

export const resetSettings = () => saveSettings(DEFAULT_SETTINGS);
