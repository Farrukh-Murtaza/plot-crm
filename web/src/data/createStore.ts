import { useSyncExternalStore } from 'react';

/**
 * Minimal localStorage-backed store. Stands in for a real API until one exists:
 * pages read through `useStore` and write through the actions in the other
 * data/* files, so swapping in fetch() later only touches those files.
 */
export interface Store<T> {
    get: () => T;
    set: (next: T | ((prev: T) => T)) => void;
    subscribe: (listener: () => void) => () => void;
    reset: () => void;
}

export const createStore = <T,>(key: string, seed: () => T): Store<T> => {
    const load = (): T => {
        try {
            const raw = localStorage.getItem(key);
            if (raw) return JSON.parse(raw) as T;
        } catch {
            /* corrupt or unavailable storage: fall back to the seed */
        }
        return seed();
    };

    let state = load();
    const listeners = new Set<() => void>();
    const notify = () => listeners.forEach((listener) => listener());
    const persist = () => {
        try {
            localStorage.setItem(key, JSON.stringify(state));
        } catch {
            /* quota or private mode: keep working in memory */
        }
    };

    return {
        get: () => state,
        set: (next) => {
            state = typeof next === 'function' ? (next as (prev: T) => T)(state) : next;
            persist();
            notify();
        },
        subscribe: (listener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        reset: () => {
            try {
                localStorage.removeItem(key);
            } catch {
                /* ignore */
            }
            state = seed();
            notify();
        },
    };
};

export const useStore = <T,>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get);
