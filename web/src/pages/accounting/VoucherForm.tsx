import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle, FileSpreadsheet, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Select, TextField, Textarea } from '../../components/ui';
import { useAccounts, useAmendVoucher, usePostVoucher, useVoucher, type JournalEntry } from '../../api/accounting';
import { day } from '../../api/mappers';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { entryNo } from '../../utils/accounting';
import { useVendors } from '../../api/society';
import { errorMessage } from '../../api/client';
import { todayISO } from '../../utils/helper';
import { formatAmount } from '../../utils/accounting';

interface Line {
    key: number;
    accountId: string;
    debit: string;
    credit: string;
    memo: string;
    /** Contractor / supplier this line was paid to (party ledger). */
    vendorId: string;
    /** Kept as they were when editing a voucher (the form has no field for them). */
    personId?: string;
    propertyId?: string;
    projectId?: string;
}

let nextKey = 1;
const emptyLine = (): Line => ({ key: nextKey++, accountId: '', debit: '', credit: '', memo: '', vendorId: '' });

const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
/** Sum in paisa, so 0.1 + 0.2 adds up exactly. */
const paisa = (v: string) => (MONEY.test(v.trim()) ? Math.round(Number(v) * 100) : 0);

const TYPE_OPTIONS = [
    { value: 'MANUAL', label: 'Journal voucher' },
    { value: 'OPENING', label: 'Opening balances' },
];

/** Opened from a ledger line's "Move": a voucher that moves that amount out of the account. */
export interface ReclassifyState {
    reclassify: {
        accountId: string; accountLabel: string; amount: string; side: 'debit' | 'credit'; entryNo: string; description: string;
        /** The original line's payee: kept on both lines, so the party ledger nets to the same total. */
        vendorId?: string;
    };
}

const fromReclassify = (state: unknown) => {
    const r = (state as ReclassifyState | null)?.reclassify;
    if (!r) return null;
    const amount = String(Number(r.amount));
    // The original line was a debit on the account: credit it here, and debit the right account.
    const vendorId = r.vendorId ?? '';
    const out = { ...emptyLine(), accountId: r.accountId, vendorId, memo: `Moved out of ${r.accountLabel}`, ...(r.side === 'debit' ? { credit: amount } : { debit: amount }) };
    const into = { ...emptyLine(), vendorId, memo: `From ${r.entryNo}`, ...(r.side === 'debit' ? { debit: amount } : { credit: amount }) };
    return { lines: [into, out], description: `Reclassify ${r.entryNo}: ${r.description}`.slice(0, 200), reference: r.entryNo };
};

/** Lines of a saved voucher, for editing it. */
const linesOf = (v: JournalEntry): Line[] =>
    v.lines.map((l) => ({
        key: nextKey++,
        accountId: l.account.id,
        debit: Number(l.debit) ? String(Number(l.debit)) : '',
        credit: Number(l.credit) ? String(Number(l.credit)) : '',
        memo: l.memo ?? '',
        vendorId: l.vendor?.id ?? '',
        personId: l.person?.id,
        propertyId: l.property?.id,
        projectId: l.project?.id,
    }));

/** /vouchers/new posts a voucher; /vouchers/:id/edit corrects one (edit with history). */
export const VoucherForm = () => {
    const { id } = useParams<{ id: string }>();
    const { data: editing, isLoading } = useVoucher(id);
    if (id && (isLoading || !editing)) return <FullPageSpinner />;
    return <VoucherFormBody key={editing?.id ?? 'new'} editing={id ? editing : undefined} />;
};

/** A manual journal voucher: any number of lines, debits must equal credits. */
const VoucherFormBody = ({ editing }: { editing?: JournalEntry }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const [preset] = useState(() => fromReclassify(location.state));
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const post = usePostVoucher();
    const amend = useAmendVoucher();
    const [date, setDate] = useState(() => (editing ? day(editing.date)! : todayISO()));
    const [sourceType, setSourceType] = useState<'MANUAL' | 'OPENING'>(() => (editing?.sourceType === 'OPENING' ? 'OPENING' : 'MANUAL'));
    const [description, setDescription] = useState(editing?.description ?? preset?.description ?? '');
    const [reference, setReference] = useState(editing?.reference ?? preset?.reference ?? '');
    const [lines, setLines] = useState<Line[]>(() => (editing ? linesOf(editing) : (preset?.lines ?? [emptyLine(), emptyLine()])));
    const [reason, setReason] = useState('');
    const [error, setError] = useState<string | null>(null);
    const saving = post.isPending || amend.isPending;
    const back = () => navigate(editing ? `/vouchers/${editing.id}` : '/vouchers');

    const accountOptions = useMemo(
        () => accounts.filter((a) => !a.isGroup && a.isActive).map((a) => ({ value: a.id, label: `${a.code} ${a.name}` })),
        [accounts],
    );

    const vendorOptions = useMemo(
        () => vendors.filter((v) => v.isActive || lines.some((l) => l.vendorId === v.id)).map((v) => ({ value: v.id, label: v.name })),
        [vendors, lines],
    );

    const totalDebit = lines.reduce((s, l) => s + paisa(l.debit), 0);
    const totalCredit = lines.reduce((s, l) => s + paisa(l.credit), 0);
    const difference = totalDebit - totalCredit;

    const update = (key: number, patch: Partial<Line>) =>
        setLines((ls) =>
            ls.map((l) => {
                if (l.key !== key) return l;
                const next = { ...l, ...patch };
                // A line is either a debit or a credit: typing one clears the other.
                if (patch.debit) next.credit = '';
                if (patch.credit) next.debit = '';
                return next;
            }),
        );

    /** Fill the selected line with whatever balances the voucher. */
    const balanceInto = (key: number) => {
        const diff = lines.filter((l) => l.key !== key).reduce((s, l) => s + paisa(l.debit) - paisa(l.credit), 0);
        if (diff === 0) return;
        const amount = (Math.abs(diff) / 100).toFixed(2).replace(/\.00$/, '');
        update(key, diff > 0 ? { credit: amount } : { debit: amount });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const used = lines.filter((l) => l.accountId || l.debit || l.credit);
        const problem =
            (!description.trim() ? 'Enter a description.' : null) ??
            (used.length < 2 ? 'A voucher needs at least two lines.' : null) ??
            used.map((l, i) =>
                !l.accountId ? `Line ${i + 1}: choose an account.` :
                !l.debit && !l.credit ? `Line ${i + 1}: enter a debit or a credit.` :
                (l.debit && !MONEY.test(l.debit.trim())) || (l.credit && !MONEY.test(l.credit.trim())) ? `Line ${i + 1}: amounts are numbers with at most 2 decimals.` :
                paisa(l.debit) + paisa(l.credit) === 0 ? `Line ${i + 1}: the amount can't be zero.` : null,
            ).find(Boolean) ??
            (difference !== 0 ? `Debits and credits differ by ${formatAmount(Math.abs(difference) / 100)}.` : null) ??
            (editing && reason.trim().length < 3 ? 'Say why the voucher is being changed.' : null);
        setError(problem ?? null);
        if (problem) return;

        const voucher = {
            date,
            description: description.trim(),
            reference: reference.trim() || undefined,
            lines: used.map((l) => ({
                accountId: l.accountId,
                debit: l.debit.trim() || undefined,
                credit: l.credit.trim() || undefined,
                memo: l.memo.trim() || undefined,
                vendorId: l.vendorId || undefined,
                personId: l.personId,
                propertyId: l.propertyId,
                projectId: l.projectId,
            })),
        };
        const done = { onSuccess: (v: JournalEntry) => navigate(`/vouchers/${v.id}`, { replace: true }) };
        if (editing) amend.mutate({ id: editing.id, ...voucher, reason: reason.trim() }, done);
        else post.mutate({ ...voucher, sourceType }, done);
    };

    return (
        <DashboardLayout title={editing ? `Edit ${entryNo(editing.entryNo)}` : 'New Voucher'} icon={FileSpreadsheet} onBack={back}>
            <form onSubmit={handleSubmit} className="space-y-6">
                {editing && (
                    <p className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
                        Saving reverses {entryNo(editing.entryNo)} on its own date and posts this version in its place. Both stay in the books, linked, with your reason in the history.
                    </p>
                )}
                <Card className="grid grid-cols-1 gap-4 p-6 md:grid-cols-4">
                    <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                    <Select compact label="Type" value={sourceType} onChange={(e) => setSourceType(e.target.value as 'MANUAL' | 'OPENING')} options={TYPE_OPTIONS} placeholder="" disabled={!!editing} />
                    <div className="md:col-span-2">
                        <TextField label="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Bill no., cheque no.…" />
                    </div>
                    <div className="md:col-span-4">
                        <TextField
                            label="Description"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder={sourceType === 'OPENING' ? 'Opening balances as of …' : 'e.g. Electricity bill for site office, November'}
                            required
                        />
                    </div>
                </Card>

                <Card className="p-6">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="text-xs text-muted-foreground">
                                    <th className="w-8 px-2 py-2 text-left">#</th>
                                    <th className="min-w-64 px-2 py-2 text-left">Account</th>
                                    <th className="w-40 px-2 py-2 text-right">Debit</th>
                                    <th className="w-40 px-2 py-2 text-right">Credit</th>
                                    <th className="min-w-44 px-2 py-2 text-left" title="Contractor or supplier, for their party ledger">Payee (optional)</th>
                                    <th className="min-w-48 px-2 py-2 text-left">Memo</th>
                                    <th className="w-16" />
                                </tr>
                            </thead>
                            <tbody>
                                {lines.map((l, i) => (
                                    <tr key={l.key} className="align-top">
                                        <td className="px-2 py-3 text-muted-foreground">{i + 1}</td>
                                        <td className="px-2 py-1">
                                            <Select compact
                                                value={l.accountId}
                                                onChange={(e) => update(l.key, { accountId: e.target.value })}
                                                options={accountOptions}
                                                placeholder="Choose account"
                                                aria-label={`Line ${i + 1} account`}
                                            />
                                        </td>
                                        <td className="px-2 py-1">
                                            <TextField inputMode="decimal" value={l.debit} onChange={(e) => update(l.key, { debit: e.target.value })} className="text-right" aria-label={`Line ${i + 1} debit`} />
                                        </td>
                                        <td className="px-2 py-1">
                                            <TextField inputMode="decimal" value={l.credit} onChange={(e) => update(l.key, { credit: e.target.value })} className="text-right" aria-label={`Line ${i + 1} credit`} />
                                        </td>
                                        <td className="px-2 py-1">
                                            <Select compact
                                                value={l.vendorId}
                                                onChange={(e) => update(l.key, { vendorId: e.target.value })}
                                                options={vendorOptions}
                                                placeholder="—"
                                                aria-label={`Line ${i + 1} payee`}
                                            />
                                        </td>
                                        <td className="px-2 py-1">
                                            <TextField value={l.memo} onChange={(e) => update(l.key, { memo: e.target.value })} aria-label={`Line ${i + 1} memo`} />
                                        </td>
                                        <td className="whitespace-nowrap px-2 py-3 text-right">
                                            {difference !== 0 && !l.debit && !l.credit && (
                                                <button type="button" onClick={() => balanceInto(l.key)} className="mr-1 text-xs text-primary hover:underline" title="Fill in the amount that balances the voucher">
                                                    Balance
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                disabled={lines.length <= 2}
                                                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                                                className="rounded p-1 text-muted-foreground hover:bg-danger/10 hover:text-danger disabled:opacity-30"
                                                aria-label={`Remove line ${i + 1}`}
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="border-t border-border font-semibold">
                                    <td />
                                    <td className="px-2 py-3">
                                        <Button type="button" variant="ghost" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
                                            <Plus size={16} className="mr-1" /> Add line
                                        </Button>
                                    </td>
                                    <td className="px-2 py-3 text-right tabular-nums">{formatAmount(totalDebit / 100)}</td>
                                    <td className="px-2 py-3 text-right tabular-nums">{formatAmount(totalCredit / 100)}</td>
                                    <td className="px-2 py-3" colSpan={2}>
                                        {difference === 0 ? (
                                            totalDebit > 0 && <span className="flex items-center gap-1 text-success"><CheckCircle size={16} /> Balanced</span>
                                        ) : (
                                            <span className="text-danger">
                                                Difference {formatAmount(Math.abs(difference) / 100)} ({difference > 0 ? 'more debit' : 'more credit'})
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </Card>

                {editing && (
                    <Card className="p-6">
                        <Textarea label="Why is it being changed?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Wrong head: this was diesel, not electricity" required maxLength={300} />
                    </Card>
                )}

                {(error || post.error || amend.error) && (
                    <p role="alert" className="whitespace-pre-line text-sm text-danger">{error || errorMessage(post.error ?? amend.error)}</p>
                )}

                <div className="flex justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={back}>Cancel</Button>
                    <Button type="submit" loading={saving} disabled={difference !== 0 || totalDebit === 0}>
                        {editing ? 'Save changes' : 'Post Voucher'}
                    </Button>
                </div>
            </form>
        </DashboardLayout>
    );
};

export default VoucherForm;
