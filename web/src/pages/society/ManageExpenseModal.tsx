import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, ExternalLink, Pencil } from 'lucide-react';
import { Button, Modal, Select, Textarea, TextField } from '../../components/ui';
import { RevisionHistory } from '../../components/RevisionHistory';
import { useAccounts } from '../../api/accounting';
import { useBill, useEditBill, useProjects, useVendors, useVoidBill, type Bill, type BillEdit } from '../../api/society';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { PAYMENT_METHODS } from '../../constants/payment';
import { isSpendAccount } from '../../utils/expenses';
import { formatAmount } from '../../utils/accounting';
import { formatDate, todayISO } from '../../utils/helper';

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const PAID_BY = [...PAYMENT_METHODS.map((m) => ({ value: m.value as string, label: `Paid now: ${m.label}` })), { value: 'credit', label: 'On credit (owed to vendor)' }];

/** "Paid now" = a settlement without its own voucher; otherwise the bill is on credit. */
const paidByOf = (b: Bill) => b.payments.find((p) => !p.journalEntryId)?.method ?? 'credit';

type Mode = 'menu' | 'edit' | 'void';

/** Edit, void and the history of one expense. Opened from the expenses table or the expense's voucher. */
export const ManageExpenseModal = ({ billId, onClose, start = 'menu' }: { billId: string; onClose: () => void; start?: Mode }) => {
    const { data: bill, isLoading, error } = useBill(billId);
    const { can } = useAuth();
    const [mode, setMode] = useState<Mode>(start);
    const live = bill && bill.status !== 'void';

    return (
        <Modal isOpen onClose={onClose} title={bill ? `Expense: ${bill.description}` : 'Expense'} maxWidth="lg">
            {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {error && <p className="text-sm text-danger">{errorMessage(error)}</p>}
            {bill && (
                <div className="space-y-4">
                    <div className="rounded-lg bg-muted p-4 text-sm">
                        <p className="font-medium text-foreground">
                            {formatAmount(bill.amount)} · {bill.account.code} {bill.account.name}
                            {bill.status === 'void' && <span className="ml-2 rounded bg-danger/10 px-2 py-0.5 text-xs text-danger">Void</span>}
                        </p>
                        <p className="text-muted-foreground">
                            {formatDate(day(bill.date)!)}
                            {bill.vendor && ` · ${bill.vendor.name}`}
                            {bill.project && ` · ${bill.project.name}`}
                            {bill.billNo && ` · Bill ${bill.billNo}`}
                        </p>
                        {Number(bill.paidAmount) > 0 && bill.status !== 'void' && (
                            <p className="text-muted-foreground">Paid {formatAmount(bill.paidAmount)}{Number(bill.balance) > 0 && `, still owed ${formatAmount(bill.balance)}`}</p>
                        )}
                    </div>

                    {mode === 'menu' && (
                        <div className="flex flex-wrap gap-2">
                            {live && can('expenses:edit') && (
                                <Button onClick={() => setMode('edit')}><Pencil size={16} className="mr-2" /> Edit expense</Button>
                            )}
                            {live && can('expenses:void') && (
                                <Button variant="secondary" className="text-danger" onClick={() => setMode('void')}><Ban size={16} className="mr-2" /> Void expense</Button>
                            )}
                            {bill.journalEntryId && can('journal:read') && (
                                <Link to={`/vouchers/${bill.journalEntryId}`} className="inline-flex items-center rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted">
                                    <ExternalLink size={16} className="mr-2" /> Open voucher
                                </Link>
                            )}
                        </div>
                    )}
                    {mode === 'edit' && <EditExpenseForm bill={bill} onDone={() => setMode('menu')} onCancel={() => setMode('menu')} />}
                    {mode === 'void' && <VoidExpenseForm bill={bill} onDone={() => setMode('menu')} onCancel={() => setMode('menu')} />}

                    {mode === 'menu' && !!bill.history?.length && <RevisionHistory revisions={bill.history} title="Changes to this expense" />}
                </div>
            )}
        </Modal>
    );
};

const EditExpenseForm = ({ bill, onDone, onCancel }: { bill: Bill; onDone: () => void; onCancel: () => void }) => {
    const edit = useEditBill();
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const laterPayments = bill.payments.filter((p) => p.journalEntryId);
    const initial = {
        date: day(bill.date)!,
        amount: String(Number(bill.amount)),
        accountId: bill.account.id,
        vendorId: bill.vendor?.id ?? '',
        projectId: bill.project?.id ?? '',
        billNo: bill.billNo ?? '',
        paidBy: paidByOf(bill) as string,
        description: bill.description,
    };
    const [form, setForm] = useState(initial);
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

    const accountOptions = useMemo(
        () => accounts.filter((a) => isSpendAccount(a) || a.id === initial.accountId).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })),
        [accounts, initial.accountId],
    );
    const vendorOptions = [{ value: '', label: 'No vendor (petty expense)' }, ...vendors.filter((v) => v.isActive || v.id === initial.vendorId).map((v) => ({ value: v.id, label: v.name }))];
    const projectOptions = [{ value: '', label: 'Not for a project' }, ...projects.map((p) => ({ value: p.id, label: p.name }))];

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!MONEY.test(form.amount.trim()) || Number(form.amount) <= 0) return setError('Enter the amount as a number, e.g. 25000.');
        if (form.paidBy === 'credit' && !form.vendorId) return setError('An expense on credit needs the vendor it is owed to.');
        if (reason.trim().length < 3) return setError('Say why the expense is being changed.');
        const changes: BillEdit = { reason: reason.trim() };
        if (form.date !== initial.date) changes.date = form.date;
        if (Number(form.amount) !== Number(initial.amount)) changes.amount = form.amount.trim();
        if (form.accountId !== initial.accountId) changes.accountId = form.accountId;
        if (form.vendorId !== initial.vendorId) changes.vendorId = form.vendorId || null;
        if (form.projectId !== initial.projectId) changes.projectId = form.projectId || null;
        if (form.billNo.trim() !== initial.billNo) changes.billNo = form.billNo.trim() || null;
        if (form.paidBy !== initial.paidBy) changes.paidBy = form.paidBy as BillEdit['paidBy'];
        if (form.description.trim() !== initial.description) changes.description = form.description.trim();
        if (Object.keys(changes).length === 1) return setError('Nothing has been changed yet.');
        setError(null);
        edit.mutate({ id: bill.id, ...changes }, { onSuccess: onDone });
    };

    return (
        <form onSubmit={submit} className="space-y-4 border-t border-border pt-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Date" type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} required />
                <TextField label="Amount (Rs)" inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} required />
            </div>
            <Select label="Spent on (head)" value={form.accountId} onChange={(e) => set({ accountId: e.target.value })} options={accountOptions} placeholder="" />
            <div className="grid gap-4 sm:grid-cols-2">
                <Select label="Vendor" value={form.vendorId} onChange={(e) => set({ vendorId: e.target.value })} options={vendorOptions} placeholder="" />
                <Select label="Project" value={form.projectId} onChange={(e) => set({ projectId: e.target.value })} options={projectOptions} placeholder="" />
                <Select label="Paid by" value={form.paidBy} onChange={(e) => set({ paidBy: e.target.value })} options={PAID_BY} placeholder="" disabled={laterPayments.length > 0} />
                <TextField label="Bill no. (optional)" value={form.billNo} onChange={(e) => set({ billNo: e.target.value })} />
            </div>
            <TextField label="Description" value={form.description} onChange={(e) => set({ description: e.target.value })} required />
            {laterPayments.length > 0 && (
                <p className="text-xs text-muted-foreground">
                    {formatAmount(laterPayments.reduce((s, p) => s + Number(p.amount), 0))} has been paid on this bill since, so the amount can't go below that and it stays on credit.
                </p>
            )}
            <Textarea label="Why is it being changed?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong head: this was diesel for the generator" required maxLength={300} />
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                A change to the amount, date, head, vendor, project or how it was paid reverses this expense's voucher and posts the corrected one, linked. Wording changes are saved in place. Both are kept in its history.
            </p>
            {(error || edit.error) && <p role="alert" className="text-sm text-danger">{error ?? errorMessage(edit.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={edit.isPending}>Save changes</Button>
            </div>
        </form>
    );
};

const VoidExpenseForm = ({ bill, onDone, onCancel }: { bill: Bill; onDone: () => void; onCancel: () => void }) => {
    const voidIt = useVoidBill();
    const [date, setDate] = useState(() => (day(bill.date)! > todayISO() ? day(bill.date)! : todayISO()));
    const [reason, setReason] = useState('');
    const paidLater = bill.payments.some((p) => p.journalEntryId);
    return (
        <form
            className="space-y-4 border-t border-border pt-4"
            onSubmit={(e) => {
                e.preventDefault();
                voidIt.mutate({ id: bill.id, date, reason: reason.trim() }, { onSuccess: onDone });
            }}
        >
            <p className="text-sm text-muted-foreground">
                The expense stays on file, crossed out. Its voucher{paidLater ? ' and the vouchers of the payments made on it are' : ' is'} reversed on this date, so the head, vendor and project totals drop by this amount.
            </p>
            <TextField label="Void date" type="date" value={date} min={day(bill.date)} onChange={(e) => setDate(e.target.value)} required />
            <Textarea label="Reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Entered twice" required maxLength={300} />
            {voidIt.error && <p role="alert" className="text-sm text-danger">{errorMessage(voidIt.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onCancel}>Cancel</Button>
                <Button type="submit" variant="danger" className="flex-1" loading={voidIt.isPending} disabled={reason.trim().length < 3}>Void expense</Button>
            </div>
        </form>
    );
};
