import { DollarSign } from 'lucide-react';
import { Card } from '../../../../components/ui';
import type { InstallmentPlan, Payment } from '../../../../types/types';
import type { PaymentFilter } from '../../../../constants/payment';
import { PaymentFilters } from './PaymentFilters';
import { PaymentList } from './PaymentList';

interface PaymentHistoryCardProps {
    payments: Payment[];
    installmentPlan?: InstallmentPlan;
    totalPaid: number;
    pendingAmount: number;
    filter: PaymentFilter;
    onFilterChange: (filter: PaymentFilter) => void;
    onAddPayment?: () => void;
    /** Mark a pending payment (e.g. a cheque) as cleared. */
    onConfirmPayment?: (paymentId: string) => void;
    confirmingId?: string;
    confirmError?: string | null;
    onSlip?: (payment: Payment) => void;
    onManage?: (payment: Payment) => void;
    expanded?: boolean;
}

export const PaymentHistoryCard = ({
    payments,
    installmentPlan,
    totalPaid,
    pendingAmount,
    filter,
    onFilterChange,
    onAddPayment,
    onConfirmPayment,
    confirmingId,
    confirmError,
    onSlip,
    onManage,
    expanded,
}: PaymentHistoryCardProps) => {
    return (
        <Card className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
                    <DollarSign size={20} className="text-primary" />
                    Payment History
                </h2>

                <PaymentFilters
                    filter={filter}
                    onFilterChange={onFilterChange}
                    onAddPayment={onAddPayment}
                />
            </div>

            <PaymentList
                payments={payments}
                filter={filter}
                installmentPlan={installmentPlan}
                totalPaid={totalPaid}
                pendingAmount={pendingAmount}
                onConfirmPayment={onConfirmPayment}
                confirmingId={confirmingId}
                onSlip={onSlip}
                onManage={onManage}
                expanded={expanded}
            />
            {confirmError && <p className="mt-3 text-sm text-danger">{confirmError}</p>}
        </Card>
    );
};
