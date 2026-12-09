import { useState } from 'react';
import { Link } from 'react-router-dom';
import { compactRupees, niceMax } from './format';

export interface Bar {
    key: string;
    /** Short label under the bar, e.g. "Nov". */
    label: string;
    value: number;
    /** Lines shown in the hover card; the first is the heading. */
    tooltip: string[];
    /** The bar to draw the eye to (e.g. this month): full colour and a value label. */
    highlight?: boolean;
    href?: string;
}

interface BarChartProps {
    bars: Bar[];
    /** Accessible name, also used for the hidden data table. */
    label: string;
    height?: number;
}

/**
 * One series of columns on a single axis. Hand-built in HTML so it follows the
 * theme: bars sit on the baseline with 4px rounded tops, gridlines are hairlines,
 * every bar has a hover/focus card and opens its page when a link is given.
 */
export const BarChart = ({ bars, label, height = 180 }: BarChartProps) => {
    const [active, setActive] = useState<string | null>(null);
    const max = niceMax(Math.max(0, ...bars.map((b) => b.value)));
    const ticks = [max, max / 2, 0];

    return (
        <figure className="relative" aria-label={label}>
            <div className="flex gap-3" style={{ height }}>
                {/* y-axis labels */}
                <div className="flex w-12 shrink-0 flex-col justify-between pb-6 text-right text-[11px] tabular-nums text-muted-foreground" aria-hidden="true">
                    {ticks.map((t) => <span key={t} className="-translate-y-1/2 first:translate-y-0 last:translate-y-1/2">{compactRupees(t)}</span>)}
                </div>
                <div className="relative flex-1">
                    {/* gridlines and baseline */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between" aria-hidden="true">
                        <div className="border-t border-border/60" />
                        <div className="border-t border-border/60" />
                        <div className="border-t border-muted-foreground/40" />
                    </div>
                    <ol className="absolute inset-0 flex items-stretch gap-0.5">
                        {bars.map((b) => {
                            const pct = max ? (b.value / max) * 100 : 0;
                            const on = active === b.key;
                            const inner = (
                                <>
                                    <div className="relative flex flex-1 items-end justify-center px-[18%]">
                                        {b.highlight && b.value > 0 && (
                                            <span className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-xs font-semibold tabular-nums text-foreground"
                                                style={{ bottom: `calc(${pct}% + 4px)` }}>
                                                {compactRupees(b.value)}
                                            </span>
                                        )}
                                        <div
                                            className={`w-full max-w-14 rounded-t-[4px] transition-colors ${b.highlight ? 'bg-(--bar)' : on ? 'bg-(--bar-hover)' : 'bg-(--bar-muted)'}`}
                                            style={{ height: `${b.value > 0 ? Math.max(pct, 1.5) : 0}%` }}
                                        />
                                    </div>
                                    <span className={`flex h-6 items-end justify-center text-xs ${b.highlight ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                                        {b.label}
                                    </span>
                                </>
                            );
                            const events = {
                                onMouseEnter: () => setActive(b.key),
                                onMouseLeave: () => setActive(null),
                                onFocus: () => setActive(b.key),
                                onBlur: () => setActive(null),
                                'aria-label': b.tooltip.join(', '),
                            };
                            const cls = `flex h-full flex-col rounded-md outline-none transition-colors ${on ? 'bg-muted/60' : ''} focus-visible:ring-2 focus-visible:ring-primary`;
                            return (
                                <li key={b.key} className="relative flex-1">
                                    {b.href
                                        ? <Link to={b.href} className={cls} {...events}>{inner}</Link>
                                        : <div tabIndex={0} className={cls} {...events}>{inner}</div>}
                                    {on && (
                                        <div role="tooltip"
                                            className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 whitespace-nowrap rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-lg">
                                            <p className="font-semibold text-foreground">{b.tooltip[0]}</p>
                                            {b.tooltip.slice(1).map((t) => <p key={t} className="tabular-nums text-muted-foreground">{t}</p>)}
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </div>
            </div>
            {/* The same numbers as a table, for screen readers. */}
            <table className="sr-only">
                <caption>{label}</caption>
                <tbody>{bars.map((b) => <tr key={b.key}><th scope="row">{b.tooltip[0]}</th><td>{b.tooltip.slice(1).join(', ')}</td></tr>)}</tbody>
            </table>
        </figure>
    );
};
