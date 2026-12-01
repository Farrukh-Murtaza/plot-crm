import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button } from '../components/ui/Button';
import type { NewPayment } from '../types/types';
import { Select, Textarea, TextField } from '../components/ui';
import { PAYMENT_TYPES, PAYMENT_METHODS } from '../constants/payment';
import { getSettings } from '../data/settings';
import { newReceiptNo, todayISO } from '../utils/helper';

const STATUS_OPTIONS = [
    { value: 'paid', label: 'Received' },
    { value: 'pending', label: 'Pending (e.g. cheque not cleared yet)' },
] as const;

interface AddPaymentFormProps {
    onSave: (data: NewPayment) => void;
    onCancel: () => void;
    isLoading?: boolean;
    /** Pre-filled values, e.g. type 'maintenance' and the amount owed when collecting dues. */
    initial?: Partial<NewPayment>;
}


const emptyForm = (): NewPayment => ({
    date: todayISO(),
    description: '',
    amount: 0,
    type: 'installment',
    method: 'cash',
    notes: '',
    receiptNo: newReceiptNo(getSettings().receiptPrefix),
    status: 'paid',
});

export const AddPaymentForm: React.FC<AddPaymentFormProps> = ({
    onSave,
    onCancel,
    isLoading = false,
    initial,
}) => {
    const [formData, setFormData] = useState<NewPayment>(() => ({ ...emptyForm(), ...initial }));
    const [error, setError] = useState<string | null>(null);

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;

        if (name === 'amount') {
            const n = parseFloat(value);
            setFormData((prev: NewPayment) => ({ ...prev, amount: isNaN(n) ? 0 : n }));
            return;
        }

        setFormData(prev => ({
            ...prev,
            [name]: value,
            // A cheque is usually pending until it clears.
            ...(name === 'method' && { status: value === 'cheque' ? 'pending' : 'paid' }),
        }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (formData.amount <= 0) {
            setError('Amount must be greater than 0.');
            return;
        }

        setError(null);
        onSave({ ...formData, description: formData.description.trim(), receiptNo: formData.receiptNo.trim(), notes: formData.notes?.trim() });
    };


    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <TextField
                label="Date"
                name="date"
                type="date"
                value={formData.date}
                onChange={handleChange}
                required
            />

            <TextField
                label="Description"
                name="description"
                type="text"
                value={formData.description}
                onChange={handleChange}
                placeholder="e.g., 3rd Installment"
                required
            />

            <div>
                <TextField
                    label="Amount (PKR)"
                    name="amount"
                    type="number"
                    value={formData.amount || ''}
                    onChange={handleChange}
                    placeholder="0"
                    required
                />
                {error && <p className="mt-1 text-xs text-danger">{error}</p>}
            </div>


            <div className="grid grid-cols-2 gap-4">
                <Select
                    label="Payment Type"
                    name="type"
                    value={formData.type}
                    onChange={handleChange}
                    options={PAYMENT_TYPES}
                />
                <Select
                    label="Payment Method"
                    name="method"
                    value={formData.method}
                    onChange={handleChange}
                    options={PAYMENT_METHODS}
                />
            </div>

            <div className="grid grid-cols-2 gap-4">
                <TextField
                    label="Receipt No."
                    name="receiptNo"
                    value={formData.receiptNo}
                    onChange={handleChange}
                    required
                />
                <Select
                    label="Status"
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    options={STATUS_OPTIONS}
                />
            </div>
            {formData.status === 'paid' && (
                <p className="text-xs text-muted-foreground">Saved as received: it goes into the books straight away and can't be edited, only reversed by an accountant.</p>
            )}

            <Textarea
                label="Notes (Optional)"
                name="notes"
                value={formData.notes}
                onChange={handleChange}
                placeholder="Additional notes about this payment..."
            />

            <div className="flex gap-3 ">
                <Button
                    type="button"
                    variant="secondary"
                    onClick={onCancel}
                    className="flex-1"
                >
                    Cancel
                </Button>
                <Button
                    type="submit"
                    loading={isLoading}
                    className="flex-1"
                >
                    <Plus size={18} className="mr-2" />
                    Add Payment
                </Button>
            </div>
        </form>
    );
};