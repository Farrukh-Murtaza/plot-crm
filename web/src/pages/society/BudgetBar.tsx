import { formatAmount } from '../../utils/accounting';

/** Spent against budget, as a bar. Red once over budget. */
export const BudgetBar = ({ budget, spent }: { budget: string | null; spent: string }) => {
    const b = Number(budget ?? 0);
    const s = Number(spent);
    if (!b) return <p className="text-xs text-muted-foreground">Spent {formatAmount(s)} · no budget set</p>;
    const pct = Math.round((s / b) * 100);
    return (
        <div>
            <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                <span>Spent {formatAmount(s)} of {formatAmount(b)}</span>
                <span className={pct > 100 ? 'font-semibold text-danger' : ''}>{pct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                <div className={`h-full rounded-full ${pct > 100 ? 'bg-danger' : 'bg-primary'}`} style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
        </div>
    );
};
