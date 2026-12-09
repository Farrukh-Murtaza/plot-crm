import { Link } from 'react-router-dom';
import type { Bill } from '../../api/society';
import { day } from '../../api/mappers';
import { formatDate } from '../../utils/helper';
import { formatAmount } from '../../utils/accounting';

const STATUS_STYLE = {
    paid: 'bg-success/10 text-success',
    partial: 'bg-warning/10 text-warning',
    unpaid: 'bg-danger/10 text-danger',
    void: 'bg-muted text-muted-foreground',
} as const;

const STATUS_LABEL = { paid: 'Paid', partial: 'Part paid', unpaid: 'Unpaid', void: 'Void' } as const;

interface BillsTableProps {
    bills: Bill[];
    onPay?: (bill: Bill) => void;
    /** Edit / void / history. Shown when the user may edit or void expenses. */
    onManage?: (bill: Bill) => void;
    /** Hide the project column on a project's own page. */
    showProject?: boolean;
    empty?: string;
}

export const BillsTable = ({ bills, onPay, onManage, showProject = true, empty = 'No expenses yet.' }: BillsTableProps) => (
    <div className="overflow-x-auto">
        <table className="w-full text-sm">
            <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="px-4 py-3 text-left">Date</th>
                    <th className="px-4 py-3 text-left">Description</th>
                    <th className="px-4 py-3 text-left">Vendor</th>
                    {showProject && <th className="px-4 py-3 text-left">Project</th>}
                    <th className="px-4 py-3 text-left">Account</th>
                    <th className="px-4 py-3 text-right">Amount</th>
                    <th className="px-4 py-3 text-right">Owed</th>
                    <th className="px-4 py-3 text-center">Status</th>
                </tr>
            </thead>
            <tbody>
                {bills.map((b) => (
                    <tr key={b.id} className={`border-b border-border/50 hover:bg-muted/30 ${b.status === 'void' ? 'text-muted-foreground' : ''}`}>
                        <td className="whitespace-nowrap px-4 py-2">{formatDate(day(b.date)!)}</td>
                        <td className={`px-4 py-2 ${b.status === 'void' ? 'line-through' : ''}`}>
                            {b.description}
                            {b.billNo && <span className="ml-1 text-xs text-muted-foreground">({b.billNo})</span>}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">{b.vendor?.name ?? '—'}</td>
                        {showProject && (
                            <td className="px-4 py-2">
                                {b.project ? <Link to={`/projects/${b.project.id}`} className="text-primary hover:underline">{b.project.name}</Link> : <span className="text-muted-foreground">—</span>}
                            </td>
                        )}
                        <td className="px-4 py-2 text-muted-foreground">
                            <Link to={`/accounts/${b.account.id}`} className="hover:text-primary hover:underline">{b.account.code} {b.account.name}</Link>
                        </td>
                        <td className={`px-4 py-2 text-right tabular-nums ${b.status === 'void' ? 'line-through' : ''}`}>{formatAmount(b.amount)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{Number(b.balance) ? formatAmount(b.balance) : '—'}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-center">
                            <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[b.status]}`}>{STATUS_LABEL[b.status]}</span>
                            {onPay && (b.status === 'unpaid' || b.status === 'partial') && (
                                <button type="button" onClick={() => onPay(b)} className="ml-2 text-xs font-medium text-primary hover:underline">
                                    Pay
                                </button>
                            )}
                            {onManage && (
                                <button type="button" onClick={() => onManage(b)} className="ml-2 text-xs font-medium text-muted-foreground hover:text-primary hover:underline">
                                    {b.status === 'void' ? 'History' : 'Manage'}
                                </button>
                            )}
                        </td>
                    </tr>
                ))}
                {bills.length === 0 && (
                    <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">{empty}</td></tr>
                )}
            </tbody>
        </table>
    </div>
);
