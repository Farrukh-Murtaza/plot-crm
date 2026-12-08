import { Plus } from 'lucide-react';
import { Button, Select } from '../../../../components/ui';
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
            <div className="w-44">
                <Select
                    compact
                    value={filter}
                    onChange={(e) => onFilterChange(e.target.value as PaymentFilter)}
                    options={FILTER_OPTIONS}
                    placeholder=""
                    aria-label="Filter payments by status"
                />
            </div>

            {onAddPayment && (
                <Button className="flex items-center gap-1" onClick={onAddPayment}>
                    <Plus size={14} />
                    Add Payment
                </Button>
            )}
        </div>
    );
};
