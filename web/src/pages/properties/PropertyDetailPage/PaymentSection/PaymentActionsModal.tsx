import { useState } from 'react';
import { Ban, CheckCircle2, Pencil, Undo2 } from 'lucide-react';
import { EditPaymentForm } from '../../../../forms/EditPaymentForm';
import { Button, Modal, TextField } from '../../../../components/ui';
import { useClearCheque, useVoidPayment } from '../../../../api/queries';
import { useAuth } from '../../../../auth/useAuth';
import { errorMessage } from '../../../../api/client';
import type { Payment } from '../../../../types/types';
import { formatCurrency, formatDate } from '../../../../utils/helper';

type Action = 'edit' | 'clear' | 'bounce' | 'void';

const todayPk = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());

/**
 * Corrections to a payment that has been received: clear a cheque at the
 * bank, mark it bounced, or void a wrong entry. Each one posts its own entry
 * to the books; nothing is deleted.
 */
export const PaymentActionsModal = ({ payment, onClose }: { payment: Payment | null; onClose: () => void }) => {
    const clear = useClearCheque();
    const voidIt = useVoidPayment();
    const { can } = useAuth();
    const canVoid = can('payments:void');
    const canEdit = can('payments:edit') && payment?.status !== 'void' && !payment?.cancelled;
    const [action, setAction] = useState<Action | null>(null);
    const [date, setDate] = useState(todayPk());
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);

    const close = () => {
        setAction(null);
        setReason('');
        setDate(todayPk());
        setError(null);
        clear.reset();
        voidIt.reset();
        onClose();
    };

    if (!payment) return null;
    // Clearing and bounced cheques are counter work (Record payments); edit and void have their own rights.
    const isCheque = payment.method === 'cheque' && can('payments:write');
    const canClear = isCheque && payment.status === 'paid' && !payment.chequeClearedAt;
    const pending = clear.isPending || voidIt.isPending;

    const submit = () => {
        setError(null);
        if (!payment.id || !action) return;
        if (date < payment.date) { setError(`The date cannot be before the payment date (${formatDate(payment.date)}).`); return; }
        if (action === 'clear') {
            clear.mutate({ id: payment.id, date }, { onSuccess: close, onError: (e) => setError(errorMessage(e)) });
            return;
        }
        if (reason.trim().length < 3) { setError('Write a short reason, e.g. "Entered twice" or "Insufficient funds".'); return; }
        voidIt.mutate(
            { id: payment.id, reason: reason.trim(), date, bounced: action === 'bounce' },
            { onSuccess: close, onError: (e) => setError(errorMessage(e)) },
        );
    };

    const choices: { id: Action; label: string; hint: string; icon: typeof Ban; show: boolean }[] = [
        { id: 'clear', label: 'Cheque cleared', hint: 'The bank has credited this cheque. Moves it from Cheques in Hand to the bank account.', icon: CheckCircle2, show: canClear },
        { id: 'bounce', label: 'Cheque bounced', hint: 'The bank returned it unpaid. The amount stops counting and the plot balance goes back up.', icon: Undo2, show: isCheque },
        { id: 'edit', label: 'Edit this payment', hint: 'Fix the date, amount, method, type, receipt no. or notes. The receipt no. stays; the change is kept in its history.', icon: Pencil, show: canEdit },
        { id: 'void', label: 'Void this payment', hint: 'Entered by mistake (wrong plot, wrong amount, entered twice). It stays on file, crossed out.', icon: Ban, show: canVoid },
    ];

    return (
        <Modal isOpen onClose={close} title={`Payment ${payment.receiptNo}`} maxWidth="md">
            <div className="space-y-4">
                <div className="rounded-lg bg-muted p-4 text-sm">
                    <p className="font-medium text-foreground">{payment.description}</p>
                    <p className="text-muted-foreground">{formatDate(payment.date)} · {formatCurrency(payment.amount)}</p>
                    {payment.chequeClearedAt && <p className="mt-1 text-success">Cheque cleared on {formatDate(payment.chequeClearedAt)}</p>}
                </div>

                <div className="space-y-2" role="radiogroup" aria-label="What happened">
                    {choices.filter((c) => c.show).map((c) => (
                        <label
                            key={c.id}
                            className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${action === c.id ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50'}`}
                        >
                            <input type="radio" name="payment-action" className="mt-1 accent-(--primary)" checked={action === c.id} onChange={() => { setAction(c.id); setError(null); }} />
                            <c.icon size={18} className={c.id === 'clear' ? 'mt-0.5 text-success' : c.id === 'edit' ? 'mt-0.5 text-primary' : 'mt-0.5 text-danger'} />
                            <span>
                                <span className="block text-sm font-medium text-foreground">{c.label}</span>
                                <span className="block text-xs text-muted-foreground">{c.hint}</span>
                            </span>
                        </label>
                    ))}
                </div>

                {action === 'edit' && payment.id && (
                    <div className="border-t border-border pt-4">
                        <EditPaymentForm payment={{ ...payment, id: payment.id }} onDone={close} onCancel={() => setAction(null)} />
                    </div>
                )}

                {action && action !== 'edit' && (
                    <div className="space-y-3">
                        <TextField label={action === 'clear' ? 'Cleared on' : 'Date'} type="date" value={date} min={payment.date} max={todayPk()} onChange={(e) => setDate(e.target.value)} />
                        {action !== 'clear' && (
                            <TextField
                                label="Reason"
                                value={reason}
                                maxLength={300}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder={action === 'bounce' ? 'e.g. Insufficient funds' : 'e.g. Entered twice'}
                            />
                        )}
                        {action !== 'clear' && (
                            <p className="text-xs text-muted-foreground">
                                A reversing voucher is posted on this date; the original stays in the books for the audit trail.
                            </p>
                        )}
                    </div>
                )}

                {error && <p role="alert" className="text-sm text-danger">{error}</p>}

                {action !== 'edit' && <div className="flex justify-end gap-2 border-t border-border pt-4">
                    <Button variant="secondary" onClick={close}>Close</Button>
                    {action && (
                        <Button variant={action === 'clear' ? 'primary' : 'danger'} loading={pending} onClick={submit}>
                            {action === 'clear' ? 'Mark cleared' : action === 'bounce' ? 'Mark bounced' : 'Void payment'}
                        </Button>
                    )}
                </div>}
            </div>
        </Modal>
    );
};
