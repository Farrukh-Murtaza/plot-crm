import { useState } from 'react';
import { AlertTriangle, Ban } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui';
import { useCancellationPreview } from '../api/queries';
import { errorMessage } from '../api/client';
import { num } from '../api/mappers';
import type { CancelInput } from '../api/types';
import { PAYMENT_METHODS, type PaymentMethod } from '../constants/payment';
import { formatCurrency, formatDate, todayISO } from '../utils/helper';

interface CancelSaleFormProps {
    propertyId: string;
    plotLabel: string;
    onSave: (input: CancelInput) => void;
    onCancel: () => void;
    isLoading?: boolean;
    error?: string | null;
}

const QUICK_DEDUCTIONS = [0, 5, 10, 20];

/**
 * Cancels the booking: the owner gets back what they paid minus the
 * deduction, and the plot becomes available again.
 */
export const CancelSaleForm = ({ propertyId, plotLabel, onSave, onCancel, isLoading, error: serverError }: CancelSaleFormProps) => {
    const preview = useCancellationPreview(propertyId, true);
    const [cancelDate, setCancelDate] = useState(todayISO);
    const [reason, setReason] = useState('');
    const [deduction, setDeduction] = useState(0);
    const [method, setMethod] = useState<PaymentMethod>('cheque');
    const [reference, setReference] = useState('');
    const [understood, setUnderstood] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (preview.isLoading) return <p className="text-sm text-muted-foreground">Loading the owner's balance…</p>;
    if (preview.error || !preview.data) {
        return <p role="alert" className="text-sm text-danger">Couldn't load the balance: {errorMessage(preview.error)}</p>;
    }

    const { owner, registeredAt, totalAmount, pendingPayments } = preview.data;
    const paid = Math.max(num(preview.data.paidAmount), 0);
    const refund = Math.max(paid - deduction, 0);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const registered = registeredAt.slice(0, 10);
        const problem =
            (!cancelDate ? 'Enter the cancellation date.' : null) ??
            (cancelDate < registered ? `The date can't be before the owner registered (${formatDate(registered)}).` : null) ??
            (reason.trim().length < 3 ? 'Enter the reason for cancelling.' : null) ??
            (deduction > paid ? `The deduction can't be more than the amount paid (${formatCurrency(paid)}).` : null) ??
            (!understood ? 'Tick the box to confirm.' : null);
        setError(problem);
        if (problem) return;
        onSave({
            cancelDate,
            reason: reason.trim(),
            deduction,
            refund: refund > 0 ? { method, reference: reference.trim() || undefined } : undefined,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 gap-3 rounded-lg bg-muted p-4 text-sm sm:grid-cols-3">
                <div>
                    <p className="text-muted-foreground">Owner</p>
                    <p className="font-medium text-foreground">{owner.name}</p>
                </div>
                <div>
                    <p className="text-muted-foreground">Sale price</p>
                    <p className="font-medium text-foreground">{totalAmount ? formatCurrency(num(totalAmount)) : '—'}</p>
                </div>
                <div>
                    <p className="text-muted-foreground">Paid by owner</p>
                    <p className="font-medium text-success">{formatCurrency(paid)}</p>
                </div>
            </div>

            {pendingPayments > 0 && (
                <div className="flex gap-2 rounded-lg border border-warning/30 bg-warning/10 p-3 text-sm text-foreground">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-warning" />
                    <span>
                        {pendingPayments} payment{pendingPayments === 1 ? ' is' : 's are'} still pending (e.g. uncleared cheques).
                        They will be voided and can't be marked received after cancelling. Return those cheques to the customer.
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField label="Cancellation Date" type="date" value={cancelDate} onChange={(e) => setCancelDate(e.target.value)} required />
                <div>
                    <TextField
                        label="Deduction kept by the society (PKR)"
                        type="number"
                        min={0}
                        max={paid}
                        value={deduction || ''}
                        placeholder="0"
                        onChange={(e) => setDeduction(Math.max(Number(e.target.value) || 0, 0))}
                    />
                    {paid > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                            {QUICK_DEDUCTIONS.map((pct) => (
                                <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setDeduction(Math.round((paid * pct) / 100))}
                                    className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                                >
                                    {pct}%
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <Textarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Buyer withdrew; installments not paid" required />

            <div className="rounded-lg border border-border p-4">
                <div className="flex items-baseline justify-between">
                    <span className="text-sm text-muted-foreground">Refund to {owner.name}</span>
                    <span className="text-xl font-bold text-foreground">{formatCurrency(refund)}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                    {formatCurrency(paid)} paid − {formatCurrency(deduction)} deduction
                </p>
                {refund > 0 && (
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Select
                            label="Refund paid by"
                            value={method}
                            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                            options={PAYMENT_METHODS}
                            placeholder=""
                        />
                        <TextField
                            label="Cheque / transaction no. (optional)"
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                        />
                    </div>
                )}
            </div>

            <label className="flex items-start gap-2 text-sm text-foreground">
                <input
                    type="checkbox"
                    checked={understood}
                    onChange={(e) => setUnderstood(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-(--primary)"
                />
                <span>
                    I understand plot {plotLabel} will be available for sale again, its price and plan will be cleared,
                    and this is posted to the accounts. It can't be undone from here.
                </span>
            </label>

            {(error || serverError) && (
                <p role="alert" className="whitespace-pre-line text-sm text-danger">{error || serverError}</p>
            )}

            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">Keep Booking</Button>
                <Button type="submit" variant="danger" loading={isLoading} className="flex-1">
                    <Ban size={18} className="mr-2" />
                    Cancel Booking
                </Button>
            </div>
        </form>
    );
};
