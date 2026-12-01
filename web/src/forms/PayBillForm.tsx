import { useState } from 'react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import type { Bill } from '../api/society';
import { day } from '../api/mappers';
import { PAYMENT_METHODS, type PaymentMethod } from '../constants/payment';
import { formatDate, todayISO } from '../utils/helper';
import { formatAmount } from '../utils/accounting';

interface PayBillFormProps {
    bill: Bill;
    onSave: (input: { date: string; amount: string; method: PaymentMethod; reference?: string }) => void;
    onCancel: () => void;
    isLoading?: boolean;
    error?: string | null;
}

/** Pay all or part of what's still owed on a bill. */
export const PayBillForm = ({ bill, onSave, onCancel, isLoading, error: serverError }: PayBillFormProps) => {
    const balance = Number(bill.balance);
    const [date, setDate] = useState(todayISO);
    const [amount, setAmount] = useState(String(balance));
    const [method, setMethod] = useState<PaymentMethod>('cheque');
    const [reference, setReference] = useState('');
    const [error, setError] = useState<string | null>(null);

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                const n = Number(amount);
                const problem =
                    (!/^\d{1,12}(\.\d{1,2})?$/.test(amount.trim()) || n <= 0 ? 'Enter the amount paid.' : null) ??
                    (n > balance ? `Only ${formatAmount(balance)} is still owed.` : null) ??
                    (date < day(bill.date)! ? `The payment can't be before the bill (${formatDate(day(bill.date)!)}).` : null);
                setError(problem);
                if (!problem) onSave({ date, amount: amount.trim(), method, reference: reference.trim() || undefined });
            }}
        >
            <div className="rounded-lg bg-muted p-4 text-sm">
                <p className="font-medium text-foreground">{bill.vendor?.name ?? 'No vendor'}: {bill.description}</p>
                <p className="text-muted-foreground">
                    Bill {formatAmount(bill.amount)} · paid {formatAmount(bill.paidAmount)} · <span className="font-medium text-danger">owed {formatAmount(bill.balance)}</span>
                </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                <TextField label="Amount (PKR)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
                <Select label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={PAYMENT_METHODS} placeholder="" />
                <TextField label="Cheque / transaction no. (optional)" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
            {(error || serverError) && <p role="alert" className="text-sm text-danger">{error || serverError}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">Cancel</Button>
                <Button type="submit" loading={isLoading} className="flex-1">Record Payment</Button>
            </div>
        </form>
    );
};
