import { useRef, type KeyboardEvent } from 'react';

export interface TabDef {
    id: string;
    label: string;
    /** A count, or an amount owed shown in red when `warn`. */
    badge?: string | number;
    warn?: boolean;
}

interface PropertyTabsProps {
    tabs: TabDef[];
    active: string;
    onChange: (id: string) => void;
}

/** Tab bar for the plot page. Arrow keys move between tabs (the usual tablist behaviour). */
export const PropertyTabs = ({ tabs, active, onChange }: PropertyTabsProps) => {
    const refs = useRef<Record<string, HTMLButtonElement | null>>({});

    const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        const target = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
        if (target < 0) return;
        e.preventDefault();
        onChange(tabs[target]!.id);
        refs.current[tabs[target]!.id]?.focus();
    };

    return (
        <div role="tablist" aria-label="Plot details" className="flex gap-1 overflow-x-auto border-b border-border print:hidden">
            {tabs.map((t, i) => {
                const selected = t.id === active;
                return (
                    <button
                        key={t.id}
                        ref={(el) => { refs.current[t.id] = el; }}
                        type="button"
                        role="tab"
                        id={`tab-${t.id}`}
                        aria-selected={selected}
                        aria-controls={`panel-${t.id}`}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => onChange(t.id)}
                        onKeyDown={(e) => onKey(e, i)}
                        className={`-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${selected ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                    >
                        {t.label}
                        {t.badge !== undefined && t.badge !== '' && (
                            <span className={`rounded-full px-2 py-0.5 text-xs ${t.warn ? 'bg-danger/15 text-danger' : 'bg-muted text-muted-foreground'}`}>{t.badge}</span>
                        )}
                    </button>
                );
            })}
        </div>
    );
};
