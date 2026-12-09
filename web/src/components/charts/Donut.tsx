import { useState } from 'react';
import { Link } from 'react-router-dom';

export interface Slice {
    key: string;
    label: string;
    value: number;
    /** A CSS colour; pass a var() so light and dark each get their own step. */
    color: string;
    href?: string;
}

interface DonutProps {
    slices: Slice[];
    /** Big figure in the middle, e.g. the total. */
    centre: string;
    centreLabel: string;
    size?: number;
}

const R = 42;
const C = 2 * Math.PI * R;
/** A 2px surface gap between segments, in the 100-unit viewBox. */
const GAP = 1.6;

/**
 * Part-to-whole ring with its legend beside it. The legend names every slice
 * with its count and share, so colour never carries the meaning alone; each row
 * opens the filtered page, and hovering a row or a segment highlights both.
 */
export const Donut = ({ slices, centre, centreLabel, size = 148 }: DonutProps) => {
    const [active, setActive] = useState<string | null>(null);
    const total = slices.reduce((s, x) => s + x.value, 0);
    const shown = slices.filter((s) => s.value > 0);
    const gap = shown.length > 1 ? GAP : 0;

    // Each segment starts where the ones before it end.
    const arcs = shown.map((s, i) => {
        const before = shown.slice(0, i).reduce((sum, x) => sum + x.value, 0);
        const len = (s.value / total) * C;
        return { ...s, dash: Math.max(len - gap, 0.5), offset: (before / total) * C };
    });

    return (
        <div className="flex items-center gap-6">
            <div className="relative shrink-0" style={{ width: size, height: size }}>
                <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
                    <circle cx="50" cy="50" r={R} fill="none" stroke="var(--muted)" strokeWidth="12" />
                    {arcs.map((a) => (
                        <circle key={a.key} cx="50" cy="50" r={R} fill="none" stroke={a.color}
                            strokeWidth={active === a.key ? 15 : 12}
                            strokeDasharray={`${a.dash} ${C - a.dash}`} strokeDashoffset={-a.offset}
                            className="transition-[stroke-width]"
                            onMouseEnter={() => setActive(a.key)} onMouseLeave={() => setActive(null)} />
                    ))}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-bold tabular-nums text-foreground">{centre}</span>
                    <span className="text-xs text-muted-foreground">{centreLabel}</span>
                </div>
            </div>
            <ul className="min-w-0 flex-1 space-y-0.5">
                {slices.map((s) => {
                    const pct = total ? Math.round((s.value / total) * 100) : 0;
                    const row = (
                        <>
                            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                            <span className="flex-1 truncate text-foreground">{s.label}</span>
                            <span className="font-semibold tabular-nums text-foreground">{s.value.toLocaleString('en-PK')}</span>
                            <span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{pct}%</span>
                        </>
                    );
                    const cls = `flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors ${active === s.key ? 'bg-muted' : ''}`;
                    const events = { onMouseEnter: () => setActive(s.key), onMouseLeave: () => setActive(null) };
                    return (
                        <li key={s.key}>
                            {s.href
                                ? <Link to={s.href} className={`${cls} hover:bg-muted`} {...events}>{row}</Link>
                                : <div className={cls} {...events}>{row}</div>}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
};
