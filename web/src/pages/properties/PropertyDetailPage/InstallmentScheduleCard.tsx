import { useState } from 'react';
import { CalendarClock, ChevronDown, ChevronUp } from 'lucide-react';
import { Card } from '../../../components/ui';
import type { ScheduleRow } from '../../../api/types';
import { formatCurrency, formatDate } from '../../../utils/helper';

const STATUS_STYLE: Record<ScheduleRow['status'], string> = {
    paid: 'bg-success/10 text-success',
    partial: 'bg-warning/10 text-warning',
    due: 'bg-warning/10 text-warning',
    overdue: 'bg-danger/10 text-danger',
    upcoming: 'bg-muted text-muted-foreground',
};

const PREVIEW = 6;

/** The server's installment schedule: each row's due date, amount, what's been paid and its status. */
/** `expanded`: start with every row shown (e.g. in its own tab). */
export const InstallmentScheduleCard = ({ schedule, expanded = false }: { schedule: ScheduleRow[]; expanded?: boolean }) => {
    const [showAll, setShowAll] = useState(expanded);
    // Start the preview at the first unpaid installment, so the useful rows are visible.
    const firstOpen = Math.max(schedule.findIndex((r) => r.status !== 'paid'), 0);
    const start = Math.max(Math.min(firstOpen, schedule.length - PREVIEW), 0);
    const rows = showAll ? schedule : schedule.slice(start, start + PREVIEW);

    return (
        <Card className="p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
                <CalendarClock size={20} className="text-primary" />
                Installment Schedule
            </h2>
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="px-3 py-2 text-left">#</th>
                            <th className="px-3 py-2 text-left">Due Date</th>
                            <th className="px-3 py-2 text-right">Amount</th>
                            <th className="px-3 py-2 text-right">Paid</th>
                            <th className="px-3 py-2 text-right">Balance</th>
                            <th className="px-3 py-2 text-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.number} className="border-b border-border/50">
                                <td className="px-3 py-2 text-muted-foreground">{row.number}</td>
                                <td className="px-3 py-2 whitespace-nowrap">{formatDate(row.dueDate)}</td>
                                <td className="px-3 py-2 text-right">{formatCurrency(Number(row.amount))}</td>
                                <td className="px-3 py-2 text-right">{formatCurrency(Number(row.paid))}</td>
                                <td className="px-3 py-2 text-right font-medium">{formatCurrency(Number(row.balance))}</td>
                                <td className="px-3 py-2 text-center">
                                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_STYLE[row.status]}`}>
                                        {row.status}
                                    </span>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {schedule.length > PREVIEW && (
                <button
                    type="button"
                    onClick={() => setShowAll((v) => !v)}
                    className="mt-4 flex items-center gap-1 text-sm text-primary hover:text-primary-hover"
                >
                    {showAll ? <>Show Less <ChevronUp size={16} /></> : <>Show all {schedule.length} installments <ChevronDown size={16} /></>}
                </button>
            )}
        </Card>
    );
};
