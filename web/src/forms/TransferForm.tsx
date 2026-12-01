import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import { Textarea } from '../components/ui';
import { getSettings } from '../data/settings';
import { toPersonInput } from '../api/mappers';
import type { TransferInput } from '../api/types';
import type { NomineeDraft, Person, PropertyDetail } from '../types/types';
import { PAYMENT_METHODS, type PaymentMethod } from '../constants/payment';
import { formatCurrency, formatDate, newReceiptNo, todayISO } from '../utils/helper';
import { buyerProblem, emptyNominee, emptyPerson, nomineeToPerson } from '../utils/person';
import { BuyerPicker } from './BuyerPicker';
import { NomineeFields } from './NomineeFields';

interface TransferFormProps {
    property: PropertyDetail;
    onSave: (input: TransferInput) => void;
    onCancel: () => void;
    isLoading?: boolean;
    error?: string | null;
}

/**
 * Resale from the current owner to a new buyer. Price, plan and payments stay
 * with the plot; what the seller paid now counts for the buyer.
 */
export const TransferForm = ({ property, onSave, onCancel, isLoading, error: serverError }: TransferFormProps) => {
    const [buyer, setBuyer] = useState<Person>(emptyPerson);
    const [nominee, setNominee] = useState<NomineeDraft | null>(null);
    const [transferDate, setTransferDate] = useState(todayISO);
    const [fee, setFee] = useState(0);
    const [feeReceived, setFeeReceived] = useState(true);
    const [receiptNo, setReceiptNo] = useState(() => newReceiptNo(getSettings().receiptPrefix));
    const [method, setMethod] = useState<PaymentMethod>('cash');
    const [notes, setNotes] = useState('');
    const [error, setError] = useState<string | null>(null);

    const seller = property.owner;
    const paid = property.financialData?.totalPaid ?? 0;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const problem =
            buyerProblem(buyer) ??
            (seller?.id && buyer.id === seller.id ? 'The buyer is already the owner.' : null) ??
            (!transferDate ? 'Enter the transfer date.' : null) ??
            (property.ownership?.registeredAt && transferDate < property.ownership.registeredAt
                ? `The transfer date can't be before the owner registered (${formatDate(property.ownership.registeredAt)}).`
                : null) ??
            (nominee && (!nominee.person.name.trim() || !nominee.person.cnic.trim() || !nominee.person.phone.trim())
                ? 'Nominee name, CNIC and phone are required (or remove the nominee).'
                : null) ??
            (fee < 0 ? 'The fee cannot be negative.' : null) ??
            (fee > 0 && feeReceived && !receiptNo.trim() ? 'Enter the receipt number for the transfer fee.' : null);
        setError(problem);
        if (problem) return;

        const nomineePerson = nominee?.person.name.trim() ? nomineeToPerson(nominee) : null;
        onSave({
            buyer: buyer.id ? { personId: buyer.id } : { person: toPersonInput(buyer) },
            nominee: nominee && nomineePerson
                ? {
                    nominee: nomineePerson.id ? { personId: nomineePerson.id } : { person: toPersonInput(nomineePerson) },
                    relation: nominee.relation,
                    relationName: nominee.relationName,
                }
                : undefined,
            transferDate,
            fee,
            feeReceipt: fee > 0 && feeReceived ? { receiptNo: receiptNo.trim(), method, date: transferDate } : undefined,
            notes: notes.trim() || undefined,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 gap-3 rounded-lg bg-muted p-4 text-sm sm:grid-cols-3">
                <div>
                    <p className="text-muted-foreground">Transferring from</p>
                    <p className="font-medium text-foreground">{seller ? `${seller.title} ${seller.name}` : '—'}</p>
                </div>
                <div>
                    <p className="text-muted-foreground">Paid so far</p>
                    <p className="font-medium text-success">{formatCurrency(paid)}</p>
                </div>
                <div>
                    <p className="text-muted-foreground">Still to pay</p>
                    <p className="font-medium text-danger">{formatCurrency(property.financialData?.pendingAmount ?? 0)}</p>
                </div>
                <p className="text-xs text-muted-foreground sm:col-span-3">
                    The price, installment plan and payment history stay with the plot. The amount paid so far is credited to the new owner.
                </p>
            </div>

            <div>
                <h3 className="mb-4 text-sm font-semibold text-foreground">New Owner</h3>
                <BuyerPicker value={buyer} onChange={setBuyer} excludeIds={seller?.id ? [seller.id] : []} />
            </div>

            <div>
                <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-foreground">Nominee of the new owner</h3>
                    <Button type="button" variant="secondary" onClick={() => setNominee((n) => (n ? null : emptyNominee(buyer.name)))}>
                        {nominee ? 'Remove Nominee' : 'Add Nominee'}
                    </Button>
                </div>
                {nominee && <NomineeFields value={nominee} onChange={setNominee} />}
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField label="Transfer Date" type="date" value={transferDate} onChange={(e) => setTransferDate(e.target.value)} required />
                <TextField
                    label="Transfer Fee (PKR)"
                    type="number"
                    min={0}
                    value={fee || ''}
                    placeholder="0"
                    onChange={(e) => setFee(Math.max(Number(e.target.value) || 0, 0))}
                />
            </div>

            {fee > 0 && (
                <div className="space-y-4 rounded-lg border border-border p-4">
                    <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <input
                            type="checkbox"
                            checked={feeReceived}
                            onChange={(e) => setFeeReceived(e.target.checked)}
                            className="h-4 w-4 accent-(--primary)"
                        />
                        Fee received now ({formatCurrency(fee)}) from the new owner
                    </label>
                    {feeReceived ? (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <TextField label="Receipt No." value={receiptNo} onChange={(e) => setReceiptNo(e.target.value)} required />
                            <Select
                                label="Payment Method"
                                value={method}
                                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                                options={PAYMENT_METHODS}
                                placeholder=""
                            />
                        </div>
                    ) : (
                        <p className="text-xs text-muted-foreground">The fee is noted on the transfer. Record the money later with Add Payment (type: Other).</p>
                    )}
                </div>
            )}

            <Textarea label="Notes (optional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Transfer deed no., witnesses" />

            {(error || serverError) && (
                <p role="alert" className="whitespace-pre-line text-sm text-danger">{error || serverError}</p>
            )}

            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">Cancel</Button>
                <Button type="submit" loading={isLoading} className="flex-1">
                    <ArrowRightLeft size={18} className="mr-2" />
                    Transfer Ownership
                </Button>
            </div>
        </form>
    );
};
