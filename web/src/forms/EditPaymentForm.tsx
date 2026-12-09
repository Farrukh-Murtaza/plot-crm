import { useState } from 'react';
import { Button, Select, Textarea, TextField } from '../components/ui';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '../constants/payment';
import { useEditPayment, type PaymentEdit } from '../api/queries';
import { errorMessage } from '../api/client';
import type { PaymentMethod, PaymentType } from '../constants/payment';

/** What the form needs: works for both the API payment and the page's mapped one. */
export interface EditablePayment {
    id: string;
    date: string;
    amount: string | number;
    type: string;
    method: string;
    receiptNo: string;
    description: string;
    notes?: string | null;
    status: string;
    chequeClearedAt?: string | null;
}

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

/**
 * Correct a saved payment. It keeps its receipt no. and id; a change to the money
 * reverses its voucher and posts the corrected one, and the change is kept in its history.
 * The plot or customer can't change here: that moves money between ledgers, so void and record again.
 */
export const EditPaymentForm = ({ payment, onDone, onCancel }: { payment: EditablePayment; onDone: () => void; onCancel: () => void }) => {
    const edit = useEditPayment();
    const initial = {
        date: payment.date.slice(0, 10),
        amount: String(Number(payment.amount)),
        type: payment.type as PaymentType,
        method: payment.method as PaymentMethod,
        receiptNo: payment.receiptNo,
        description: payment.description,
        notes: payment.notes ?? '',
    };
    const [form, setForm] = useState(initial);
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const cleared = !!payment.chequeClearedAt;
    const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!MONEY.test(form.amount.trim()) || Number(form.amount) <= 0) return setError('Enter the amount as a number, e.g. 25000.');
        if (reason.trim().length < 3) return setError('Say why the payment is being changed.');
        // Only what changed goes to the server, so the history lists just that.
        const changes: PaymentEdit = { reason: reason.trim() };
        if (form.date !== initial.date) changes.date = form.date;
        if (Number(form.amount) !== Number(initial.amount)) changes.amount = form.amount.trim();
        if (form.type !== initial.type) changes.type = form.type;
        if (form.method !== initial.method) changes.method = form.method;
        if (form.receiptNo.trim() !== initial.receiptNo) changes.receiptNo = form.receiptNo.trim();
        if (form.description.trim() !== initial.description) changes.description = form.description.trim();
        if (form.notes.trim() !== initial.notes) changes.notes = form.notes.trim() || null;
        if (Object.keys(changes).length === 1) return setError('Nothing has been changed yet.');
        setError(null);
        edit.mutate({ id: payment.id, ...changes }, { onSuccess: onDone });
    };

    const moneyChanges = form.date !== initial.date || Number(form.amount) !== Number(initial.amount) || form.type !== initial.type || form.method !== initial.method;

    return (
        <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} required />
                <TextField label="Amount (Rs)" inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} required disabled={cleared} />
                <Select label="Payment for" value={form.type} onChange={(e) => set({ type: e.target.value as typeof form.type })} options={[...PAYMENT_TYPES]} placeholder="" />
                <Select label="Method" value={form.method} onChange={(e) => set({ method: e.target.value as typeof form.method })} options={[...PAYMENT_METHODS]} placeholder="" disabled={cleared} />
                <TextField label="Receipt no." value={form.receiptNo} onChange={(e) => set({ receiptNo: e.target.value })} required />
                <TextField label="Description" value={form.description} onChange={(e) => set({ description: e.target.value })} required />
            </div>
            <Textarea label="Notes (optional)" rows={2} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            {cleared && <p className="text-xs text-muted-foreground">This cheque has been cleared into the bank, so its amount and method can't change. Void it and record it again instead.</p>}
            <Textarea label="Why is it being changed?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Typed 50,000 instead of 45,000" required maxLength={300} />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                {moneyChanges && payment.status === 'paid'
                    ? 'Saving reverses this payment’s voucher and posts the corrected one, linked. The receipt no. stays the same, and the plot balance updates by itself.'
                    : 'The receipt no. stays the same. The change and your reason are kept in its history.'}
                {' '}To move it to another plot or customer, void it and record it again.
            </p>
            {(error || edit.error) && <p role="alert" className="text-sm text-danger">{error ?? errorMessage(edit.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={edit.isPending}>Save changes</Button>
            </div>
        </form>
    );
};
