import type { Who } from './who';

/** Small segmented switch used inside a Settings tab (Users, Activity log). */
export const WhoTabs = ({ who, onChange }: { who: Who; onChange: (w: Who) => void }) => (
    <div role="tablist" aria-label="Staff or customer portal" className="inline-flex rounded-lg bg-muted p-1">
        {(['staff', 'customers'] as const).map((w) => (
            <button
                key={w}
                type="button"
                role="tab"
                aria-selected={who === w}
                onClick={() => onChange(w)}
                className={`rounded-md px-4 py-1.5 text-sm transition-colors ${who === w ? 'bg-surface font-semibold text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            >
                {w === 'staff' ? 'Staff' : 'Customer portal'}
            </button>
        ))}
    </div>
);
