import { Plus } from 'lucide-react';
import { Button } from '../../../../components/ui';
import type { PaymentFilter } from '../../../../constants/payment';

interface PaymentFiltersProps {
    filter: PaymentFilter;
    onFilterChange: (filter: PaymentFilter) => void;
    onAddPayment?: () => void;
}

const FILTER_OPTIONS: { value: PaymentFilter; label: string }[] = [
    { value: 'all', label: 'All Payments' },
    { value: 'paid', label: 'Paid' },
    { value: 'pending', label: 'Pending' },
    { value: 'overdue', label: 'Overdue' },
    { value: 'void', label: 'Void' },
];

export const PaymentFilters = ({ filter, onFilterChange, onAddPayment }: PaymentFiltersProps) => {
    return (
        <div className="flex flex-wrap gap-2">
            <select
                value={filter}
                onChange={(e) => onFilterChange(e.target.value as PaymentFilter)}
                className="px-2 py-1 bg-input text-foreground border border-border rounded-lg text-sm focus:ring-2 focus:ring-ring focus:border-primary outline-none"
                aria-label="Filter payments by status"
            >
                {FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                        {option.label}
                    </option>
                ))}
            </select>

            {onAddPayment && (
                <Button className="flex items-center gap-1" onClick={onAddPayment}>
                    <Plus size={14} />
                    Add Payment
                </Button>
            )}
        </div>
    );
};
