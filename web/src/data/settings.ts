import type { AppSettings } from '../types/types';
import { createStore, useStore } from './createStore';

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
};

export const settingsStore = createStore<AppSettings>('royal-estates:v1:settings', () => DEFAULT_SETTINGS);

// merge over the defaults so settings added later never read as undefined
export const useSettings = (): AppSettings => ({ ...DEFAULT_SETTINGS, ...useStore(settingsStore) });
export const getSettings = (): AppSettings => ({ ...DEFAULT_SETTINGS, ...settingsStore.get() });

export const saveSettings = (settings: AppSettings) => settingsStore.set(settings);
export const resetSettings = () => settingsStore.reset();
