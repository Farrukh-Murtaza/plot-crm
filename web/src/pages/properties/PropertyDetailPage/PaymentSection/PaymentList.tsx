import { useMemo, useState } from 'react';
import {
    ChevronDown,
    ChevronUp,
    CreditCard,
    DollarSign,
    FileText,
    MoreHorizontal,
    Receipt,
    TrendingUp,
} from 'lucide-react';
import { PaymentStatusBadge } from '../../../../components/badges';
import type { InstallmentPlan, Payment } from '../../../../types/types';
import type { PaymentFilter } from '../../../../constants/payment';
import { formatCurrency, formatDate } from '../../../../utils/helper';

interface PaymentListProps {
    payments: Payment[];
    filter: PaymentFilter;
    installmentPlan?: InstallmentPlan;
    totalPaid: number;
    pendingAmount: number;
    onConfirmPayment?: (paymentId: string) => void;
    confirmingId?: string;
    /** Shows a Slip button on each payment (view, download, email). */
    onSlip?: (payment: Payment) => void;
    /** Shows a Manage button on received payments: clear / bounce a cheque, or void. */
    onManage?: (payment: Payment) => void;
    /** Start with every payment shown. */
    expanded?: boolean;
}

const PAGE_SIZE = 5;

const getPaymentMethodIcon = (method: Payment['method']) => {
    switch (method) {
        case 'cash': return <DollarSign size={14} className="text-success" />;
        case 'bank_transfer': return <TrendingUp size={14} className="text-primary" />;
        case 'cheque': return <FileText size={14} className="text-warning" />;
        case 'online': return <CreditCard size={14} className="text-info" />;
        default: return <DollarSign size={14} />;
    }
};

const getPaymentMethodLabel = (method: Payment['method']) => {
    switch (method) {
        case 'cash': return 'Cash';
        case 'bank_transfer': return 'Bank Transfer';
        case 'cheque': return 'Cheque';
        case 'online': return 'Online';
        default: return method;
    }
};

export const PaymentList = ({
    payments,
    filter,
    installmentPlan,
    totalPaid,
    pendingAmount,
    onConfirmPayment,
    confirmingId,
    onSlip,
    onManage,
    expanded = false,
}: PaymentListProps) => {
    const [showAll, setShowAll] = useState(expanded);

    const filteredPayments = useMemo(() => {
        if (filter === 'all') return payments;
        return payments.filter((p) => p.status === filter);
    }, [payments, filter]);

    const displayedPayments = showAll ? filteredPayments : filteredPayments.slice(0, PAGE_SIZE);

    const { totalInstallments = 0, paidInstallments = 0, nextDueDate } = installmentPlan ?? ({} as Partial<InstallmentPlan>);
    const completionPercentage = totalInstallments > 0
        ? (paidInstallments / totalInstallments) * 100
        : 0;

    return (
        <div>
            {/* Installment Progress */}
            <div className="mb-4 p-4 bg-muted rounded-lg">
                <div className="flex justify-between text-sm mb-2">
                    <span className="text-muted-foreground">Installment Progress</span>
                    <span className="font-medium">
                        {paidInstallments}/{totalInstallments}
                    </span>
                </div>
                <div className="w-full h-2 bg-border rounded-full overflow-hidden">
                    <div
                        className="h-full bg-primary rounded-full transition-all"
                        style={{ width: `${completionPercentage}%` }}
                    />
                </div>
                <div className="flex justify-between text-xs text-muted-foreground mt-2">
                    <span>{completionPercentage.toFixed(0)}% Complete</span>
                    {nextDueDate && <span>Next Due: {formatDate(nextDueDate)}</span>}
                </div>
            </div>

            {/* Payment Table */}
            <div className="overflow-x-auto">
                <table className="w-full">
                    <thead>
                        <tr className="text-xs text-muted-foreground border-b border-border">
                            <th className="text-left py-2 px-3">Date</th>
                            <th className="text-left py-2 px-3">Description</th>
                            <th className="text-left py-2 px-3">Receipt</th>
                            <th className="text-left py-2 px-3">Method</th>
                            <th className="text-right py-2 px-3">Amount</th>
                            <th className="text-center py-2 px-3">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {displayedPayments.map((payment) => (
                            <tr
                                key={payment.id}
                                className={`border-b border-border/50 hover:bg-muted/50 transition-colors ${payment.status === 'void' ? 'opacity-60' : ''}`}
                            >
                                <td className="py-3 px-3 text-sm text-foreground whitespace-nowrap">
                                    {formatDate(payment.date)}
                                </td>
                                <td className="py-3 px-3 text-sm text-foreground">
                                    {payment.description}
                                    {payment.status === 'void' && (
                                        <span className="block text-xs text-danger">
                                            {payment.bounced ? 'Bounced' : 'Void'}{payment.voidReason ? `: ${payment.voidReason.replace(/^Cheque bounced: /, '')}` : ''}{payment.voidedBy ? ` (${payment.voidedBy})` : ''}
                                        </span>
                                    )}
                                    {payment.method === 'cheque' && payment.status === 'paid' && (
                                        <span className={`block text-xs ${payment.chequeClearedAt ? 'text-success' : 'text-warning'}`}>
                                            {payment.chequeClearedAt ? `Cheque cleared ${formatDate(payment.chequeClearedAt)}` : 'Cheque not yet cleared'}
                                        </span>
                                    )}
                                </td>
                                <td className="py-3 px-3 text-sm font-mono text-foreground">
                                    {payment.receiptNo}
                                </td>
                                <td className="py-3 px-3 text-sm flex items-center gap-1">
                                    {getPaymentMethodIcon(payment.method)}
                                    {getPaymentMethodLabel(payment.method)}
                                </td>
                                <td className={`py-3 px-3 text-sm text-right font-medium text-foreground ${payment.status === 'void' ? 'line-through' : ''}`}>
                                    {formatCurrency(payment.amount)}
                                </td>
                                <td className="py-3 px-3 text-center">
                                    <div className="flex items-center justify-center gap-2">
                                        <PaymentStatusBadge status={payment.status} />
                                        {onSlip && payment.id && (
                                            <button
                                                type="button"
                                                onClick={() => onSlip(payment)}
                                                className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground hover:border-primary hover:text-primary print:hidden"
                                                aria-label={`Payment slip ${payment.receiptNo}`}
                                                title="View, download or email the payment slip"
                                            >
                                                <Receipt size={12} /> Slip
                                            </button>
                                        )}
                                        {onManage && payment.id && payment.status !== 'void' && !payment.cancelled && (
                                            <button
                                                type="button"
                                                onClick={() => onManage(payment)}
                                                className="inline-flex items-center rounded-md border border-border px-1.5 py-0.5 text-muted-foreground hover:border-primary hover:text-primary print:hidden"
                                                aria-label={`Manage payment ${payment.receiptNo}`}
                                                title="Cheque cleared or bounced, or void this payment"
                                            >
                                                <MoreHorizontal size={14} />
                                            </button>
                                        )}
                                    </div>
                                    {onConfirmPayment && (payment.status === 'pending' || payment.status === 'overdue') && !payment.cancelled && payment.id && (
                                        <button
                                            type="button"
                                            disabled={confirmingId === payment.id}
                                            onClick={() => onConfirmPayment(payment.id!)}
                                            className="mt-1 block w-full text-xs font-medium text-primary hover:text-primary-hover disabled:opacity-50"
                                            title="The money has been received (e.g. the cheque cleared). Posts it to the books."
                                        >
                                            {confirmingId === payment.id ? 'Confirming…' : 'Mark received'}
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}

                        {displayedPayments.length === 0 && (
                            <tr>
                                <td colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                                    No payments match this filter.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {filteredPayments.length > PAGE_SIZE && (
                <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="mt-4 text-sm text-primary hover:text-primary-hover transition-colors flex items-center gap-1"
                >
                    {showAll ? (
                        <>Show Less <ChevronUp size={16} /></>
                    ) : (
                        <>View All Payments ({filteredPayments.length}) <ChevronDown size={16} /></>
                    )}
                </button>
            )}

            {/* Payment Summary */}
            <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-border">
                <div className="text-center">
                    <p className="text-xs text-muted-foreground">Total Received</p>
                    <p className="text-sm font-bold text-success">{formatCurrency(totalPaid)}</p>
                </div>
                <div className="text-center">
                    <p className="text-xs text-muted-foreground">Total Pending</p>
                    <p className="text-sm font-bold text-danger">{formatCurrency(pendingAmount)}</p>
                </div>
                <div className="text-center">
                    <p className="text-xs text-muted-foreground">Total Installments</p>
                    <p className="text-sm font-bold text-foreground">{totalInstallments}</p>
                </div>
            </div>
        </div>
    );
};
