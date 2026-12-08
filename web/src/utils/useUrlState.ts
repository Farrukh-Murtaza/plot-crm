import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * A filter kept in the page address (?status=available), so links from the
 * dashboard open the filtered view and refresh / Back keep it. The default
 * value is left out of the address.
 */
export const useUrlState = (key: string, fallback: string) => {
    const [params, setParams] = useSearchParams();
    const value = params.get(key) ?? fallback;
    const setValue = useCallback(
        (next: string) =>
            setParams(
                (p) => {
                    const n = new URLSearchParams(p);
                    if (next === fallback || next === '') n.delete(key);
                    else n.set(key, next);
                    return n;
                },
                { replace: true },
            ),
        [key, fallback, setParams],
    );
    return [value, setValue] as const;
};
