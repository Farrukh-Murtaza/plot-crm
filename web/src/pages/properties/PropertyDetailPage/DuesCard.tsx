import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button, Card } from '../../../components/ui';
import { openDuesBills, useDuesRuns, usePlotDues, type PlotDues } from '../../../api/society';
import { useAuth } from '../../../auth/useAuth';
import { formatAmount, monthName } from '../../../utils/accounting';

const STATUS_STYLE = { paid: 'text-success', partial: 'text-warning', unpaid: 'text-danger' } as const;
const STATUS_LABEL = { paid: 'Paid', partial: 'Part paid', unpaid: 'Unpaid' } as const;
const SHOW = 6;

interface DuesCardProps {
    propertyId: string;
    /** Opens the payment form pre-filled for dues. */
    onReceive?: (dues: PlotDues) => void;
    expanded?: boolean;
}

/** This plot's monthly dues: what's owed and the last few months. Hidden if it has never been billed. */
export const DuesCard = ({ propertyId, onReceive, expanded = false }: DuesCardProps) => {
    const { data } = usePlotDues(propertyId);
    const { can } = useAuth();
    const { data: runs = [] } = useDuesRuns(can('payments:read'));
    const runOf = (period: string) => runs.find((r) => r.period === period)?.id;
    const [showAll, setShowAll] = useState(expanded);
    if (!data || (data.months.length === 0 && Number(data.paid) === 0)) return null;

    const balance = Number(data.balance);
    const months = [...data.months].reverse();
    const shown = showAll ? months : months.slice(0, SHOW);

    return (
        <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <CalendarClock size={16} className="text-primary" /> Monthly Dues
                </h2>
                {onReceive && balance > 0 && <Button variant="secondary" onClick={() => onReceive(data)}>Receive</Button>}
            </div>
            <p className={`text-2xl font-bold tabular-nums ${balance > 0 ? 'text-danger' : 'text-success'}`}>
                {balance > 0 ? formatAmount(balance) : balance < 0 ? `${formatAmount(-balance)} advance` : 'All paid'}
            </p>
            <p className="mb-4 text-xs text-muted-foreground">
                {balance > 0 ? `${data.unpaidMonths} month${data.unpaidMonths === 1 ? '' : 's'} unpaid, since ${monthName(data.oldestUnpaid!)}` : `Billed ${formatAmount(data.billed)} · paid ${formatAmount(data.paid)}`}
            </p>
            <ul className="space-y-1.5 text-sm">
                {shown.map((m) => (
                    <li key={m.id} className="flex justify-between">
                        <span className="text-foreground">{monthName(m.period)}</span>
                        <span className="tabular-nums">
                            {runOf(m.period) && (
                                <button type="button" onClick={() => void openDuesBills(runOf(m.period)!, [propertyId])}
                                    className="mr-3 text-xs text-primary hover:underline" title="Print this month's bill">Bill</button>
                            )}
                            {formatAmount(m.amount)} <span className={`ml-2 text-xs ${STATUS_STYLE[m.status]}`}>{STATUS_LABEL[m.status]}</span>
                        </span>
                    </li>
                ))}
            </ul>
            {months.length > SHOW && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-3 text-sm text-primary hover:underline">
                    {showAll ? 'Show less' : `All ${months.length} months`}
                </button>
            )}
        </Card>
    );
};
