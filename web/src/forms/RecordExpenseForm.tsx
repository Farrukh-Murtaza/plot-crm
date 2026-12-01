import { useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import { useAccounts } from '../api/accounting';
import { useProjects, useVendors, type BillInput } from '../api/society';
import { PAYMENT_METHODS, type PaymentMethod } from '../constants/payment';
import { todayISO } from '../utils/helper';
import { formatAmount } from '../utils/accounting';

interface RecordExpenseFormProps {
    onSave: (input: BillInput) => void;
    onCancel: () => void;
    isLoading?: boolean;
    error?: string | null;
    /** Pre-select a project, e.g. when opened from a project's page. */
    projectId?: string;
}

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;

/** Accounts money can be spent on: expenses, plus capital work and fixed assets. Not cash, bank or receivables. */
const isSpendAccount = (a: { type: string; code: string; isGroup: boolean; isActive: boolean }) =>
    !a.isGroup && a.isActive &&
    (a.type === 'EXPENSE' || (a.type === 'ASSET' && !a.code.startsWith('11') && !['1210', '1220', '1230'].includes(a.code)));

export const RecordExpenseForm = ({ onSave, onCancel, isLoading, error: serverError, projectId: initialProject }: RecordExpenseFormProps) => {
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const [date, setDate] = useState(todayISO);
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [accountId, setAccountId] = useState('');
    const [vendorId, setVendorId] = useState('');
    const [projectId, setProjectId] = useState(initialProject ?? '');
    const [billNo, setBillNo] = useState('');
    const [paidNow, setPaidNow] = useState(true);
    const [method, setMethod] = useState<PaymentMethod>('cash');
    const [reference, setReference] = useState('');
    const [error, setError] = useState<string | null>(null);

    const accountOptions = useMemo(
        () => accounts.filter(isSpendAccount).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })),
        [accounts],
    );
    const vendorOptions = [{ value: '', label: 'No vendor (petty expense)' }, ...vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name }))];
    const projectOptions = [
        { value: '', label: 'Not for a project' },
        ...projects.map((p) => ({ value: p.id, label: p.parentId ? `  ${p.name}` : p.name })),
    ];
    const owed = !paidNow;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const problem =
            (!description.trim() ? 'Describe the expense.' : null) ??
            (!MONEY.test(amount.trim()) || Number(amount) <= 0 ? 'Enter the amount (up to 2 decimals).' : null) ??
            (!accountId ? 'Choose what it was spent on.' : null) ??
            (owed && !vendorId ? 'A bill to pay later needs a vendor. Pick one, or mark it as paid now.' : null);
        setError(problem);
        if (problem) return;
        onSave({
            date,
            description: description.trim(),
            amount: amount.trim(),
            accountId,
            billNo: billNo.trim() || undefined,
            vendorId: vendorId || undefined,
            projectId: projectId || undefined,
            payNow: paidNow ? { method, reference: reference.trim() || undefined } : undefined,
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                <TextField label="Amount (PKR)" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" required />
            </div>
            <TextField label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Road carpeting, Block A first stage" required />
            <Select label="Spent on (account)" value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accountOptions} placeholder="Choose account" required />
            <p className="-mt-2 text-xs text-muted-foreground">
                Use 1320 Development Work-in-Progress for building roads, sewerage and other works that add to the plots' value; an expense account for running costs.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Select label="Vendor" value={vendorId} onChange={(e) => setVendorId(e.target.value)} options={vendorOptions} placeholder="" />
                <Select label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projectOptions} placeholder="" />
            </div>
            <TextField label="Vendor's bill / invoice no. (optional)" value={billNo} onChange={(e) => setBillNo(e.target.value)} />

            <div className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex flex-wrap gap-4 text-sm">
                    <label className="flex items-center gap-2 text-foreground">
                        <input type="radio" name="paid" checked={paidNow} onChange={() => setPaidNow(true)} className="accent-(--primary)" />
                        Paid now
                    </label>
                    <label className="flex items-center gap-2 text-foreground">
                        <input type="radio" name="paid" checked={!paidNow} onChange={() => setPaidNow(false)} className="accent-(--primary)" />
                        On credit: pay the vendor later
                    </label>
                </div>
                {paidNow ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Select label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} options={PAYMENT_METHODS} placeholder="" />
                        <TextField label="Cheque / transaction no. (optional)" value={reference} onChange={(e) => setReference(e.target.value)} />
                    </div>
                ) : (
                    <p className="text-xs text-muted-foreground">
                        {amount && MONEY.test(amount) ? `${formatAmount(amount)} will show as owed to the vendor` : 'It will show as owed to the vendor'} until you record a payment.
                    </p>
                )}
            </div>

            {(error || serverError) && <p role="alert" className="whitespace-pre-line text-sm text-danger">{error || serverError}</p>}

            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">Cancel</Button>
                <Button type="submit" loading={isLoading} className="flex-1">
                    <Receipt size={18} className="mr-2" /> Record Expense
                </Button>
            </div>
        </form>
    );
};
