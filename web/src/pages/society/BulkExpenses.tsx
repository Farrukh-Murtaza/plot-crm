import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle, ClipboardPaste, Plus, Receipt, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, Textarea, TextField } from '../../components/ui';
import { useAccounts } from '../../api/accounting';
import { useProjects, useRecordBills, useVendors } from '../../api/society';
import { errorMessage } from '../../api/client';
import { PAYMENT_METHODS, type PaymentMethod } from '../../constants/payment';
import { todayISO } from '../../utils/helper';
import { entryNo, formatAmount } from '../../utils/accounting';
import { guessOption, isMoney, matchOption, parseAmount, parseDate, parseTsv, type MatchOption } from '../../utils/bulk';
import { isSpendAccount } from '../../utils/expenses';

/** How a row was paid: a payment method, or owed to the vendor. */
type PaidBy = PaymentMethod | 'credit';

interface Row {
    key: number;
    date: string;
    accountId: string;
    description: string;
    vendorId: string;
    projectId: string;
    paidBy: PaidBy;
    billNo: string;
    amount: string;
    /** Set when the head / vendor was guessed from the description, so it gets a second look. */
    guessed?: boolean;
    guessedVendor?: boolean;
}

const PAID_BY_OPTIONS = [...PAYMENT_METHODS.map((m) => ({ value: m.value as string, label: m.label })), { value: 'credit', label: 'On credit (owe vendor)' }];

let nextKey = 1;
const blank = (date: string, paidBy: PaidBy = 'cash'): Row => ({
    key: nextKey++, date, accountId: '', description: '', vendorId: '', projectId: '', paidBy, billNo: '', amount: '',
});
/** A cell that is only a way of paying: "Cash", "Bank", "Cheque", "Online", "Credit". */
const PAID_BY_WORDS: Record<string, PaidBy> = {
    cash: 'cash', bank: 'bank_transfer', 'bank transfer': 'bank_transfer', transfer: 'bank_transfer', cheque: 'cheque', check: 'cheque',
    online: 'online', credit: 'credit', 'on credit': 'credit', udhaar: 'credit', udhar: 'credit', owed: 'credit',
};
const paidByOf = (cell: string): PaidBy | null => PAID_BY_WORDS[cell.toLowerCase().replace(/\s+/g, ' ').trim()] ?? null;

const isUsed = (r: Row) => !!(r.accountId || r.amount || r.description.trim());

/**
 * Record many expenses at once: one row each, as in the expense register.
 * Rows can be pasted from Excel. Saving records every row or none.
 */
export const BulkExpenses = () => {
    const navigate = useNavigate();
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const save = useRecordBills();

    const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 5 }, () => blank(todayISO())));
    const [pasting, setPasting] = useState(false);
    const [pasteText, setPasteText] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [done, setDone] = useState<{ row: number; journalEntryId: string; entryNo: number }[] | null>(null);

    const headOptions: MatchOption[] = useMemo(
        () => accounts.filter(isSpendAccount).map((a) => ({ value: a.id, label: `${a.code} ${a.name}`, keys: [a.code, a.name] })),
        [accounts],
    );
    const headNames = useMemo(() => accounts.filter(isSpendAccount).map((a) => ({ value: a.id, label: a.name })), [accounts]);
    const vendorOptions: MatchOption[] = useMemo(() => vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name })), [vendors]);
    const projectOptions: MatchOption[] = useMemo(() => projects.map((p) => ({ value: p.id, label: p.name })), [projects]);

    const used = rows.filter(isUsed);
    const rowProblem = (r: Row) =>
        !parseDate(r.date) ? 'date' :
        !r.accountId ? 'choose what it was spent on' :
        !r.description.trim() ? 'describe the expense' :
        !isMoney(r.amount) ? 'amount' :
        r.paidBy === 'credit' && !r.vendorId ? 'on credit needs a vendor' : null;
    const total = used.reduce((s, r) => s + (isMoney(r.amount) ? Number(r.amount) : 0), 0);
    const owed = used.reduce((s, r) => s + (r.paidBy === 'credit' && isMoney(r.amount) ? Number(r.amount) : 0), 0);
    const byHead = (() => {
        const m = new Map<string, { label: string; amount: number; n: number }>();
        for (const r of used) {
            if (!r.accountId || !isMoney(r.amount)) continue;
            const label = headOptions.find((o) => o.value === r.accountId)?.label ?? '';
            const h = m.get(r.accountId) ?? { label, amount: 0, n: 0 };
            h.amount += Number(r.amount);
            h.n++;
            m.set(r.accountId, h);
        }
        return [...m.values()].sort((a, b) => b.amount - a.amount);
    })();

    const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    const addRows = (n: number) =>
        setRows((rs) => {
            const last = rs[rs.length - 1];
            return [...rs, ...Array.from({ length: n }, () => blank(last?.date ?? todayISO(), last?.paidBy))];
        });

    /** Every cell is recognised by what it looks like, so column order doesn't matter. */
    const applyPaste = () => {
        const parsed: Row[] = [];
        for (const cells of parseTsv(pasteText)) {
            const row = blank(todayISO());
            const leftover: string[] = [];
            let dated = false;
            let paid = false;
            for (const cell of cells) {
                if (!cell) continue;
                const date = !dated && parseDate(cell);
                if (date) { row.date = date; dated = true; continue; }
                const amount = !row.amount && /^[\d,.\s]+$|^rs/i.test(cell) && parseAmount(cell);
                if (amount) { row.amount = amount; continue; }
                const by = !paid && paidByOf(cell);
                if (by) { row.paidBy = by; paid = true; continue; }
                const head = !row.accountId && matchOption(cell, headOptions);
                if (head) { row.accountId = head; if (!/^\d{4}$/.test(cell)) leftover.push(cell); continue; }
                const vendor = !row.vendorId && matchOption(cell, vendorOptions);
                if (vendor) { row.vendorId = vendor; leftover.push(cell); continue; }
                const project = !row.projectId && matchOption(cell, projectOptions);
                if (project) { row.projectId = project; continue; }
                leftover.push(cell);
            }
            row.description = leftover.join(' · ').slice(0, 300);
            if (!row.accountId && row.description) {
                const guess = guessOption(row.description, headNames);
                if (guess) { row.accountId = guess; row.guessed = true; }
            }
            if (!row.vendorId && row.description) {
                const guess = guessOption(row.description, vendorOptions);
                if (guess) { row.vendorId = guess; row.guessedVendor = true; }
            }
            // A header line ("Date  Description  Amount") has neither a date nor an amount.
            if (dated || row.amount) parsed.push(row);
        }
        if (!parsed.length) { setProblem('Nothing to paste: each line needs at least a date or an amount.'); return; }
        setRows((rs) => [...rs.filter(isUsed), ...parsed]);
        setPasteText('');
        setPasting(false);
        setProblem(null);
    };

    const submit = () => {
        if (!used.length) { setProblem('Fill in at least one row.'); return; }
        const bad = used.map((r, i) => [i, rowProblem(r)] as const).find(([, p]) => p);
        if (bad) { setProblem(`Row ${bad[0] + 1}: ${bad[1]}.`); return; }
        setProblem(null);
        save.mutate(
            used.map((r) => ({
                date: parseDate(r.date)!,
                accountId: r.accountId,
                description: r.description.trim(),
                amount: r.amount.trim(),
                billNo: r.billNo.trim() || undefined,
                vendorId: r.vendorId || undefined,
                projectId: r.projectId || undefined,
                payNow: r.paidBy === 'credit' ? undefined : { method: r.paidBy },
            })),
            {
                onSuccess: (res) => {
                    setDone(res.recorded);
                    const last = used[used.length - 1]!;
                    setRows(Array.from({ length: 5 }, () => blank(last.date, last.paidBy)));
                },
            },
        );
    };

    const sel = (opts: MatchOption[]) => opts.map((o) => ({ value: o.value, label: o.label }));

    return (
        <DashboardLayout title="Expenses: Bulk Entry" icon={Receipt} onBack={() => navigate('/expenses')}>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="max-w-3xl text-sm text-muted-foreground">
                    One row per expense. Each row is recorded like "Record Expense" (with its own voucher), and nothing is saved unless every row
                    is right. "On credit" rows show as owed to the vendor until paid. Paste rows straight from Excel: dates, amounts, heads, vendors
                    and "cash / bank / credit" are recognised.
                </p>
                <Button variant="secondary" className="flex shrink-0 items-center gap-2" onClick={() => setPasting(true)}>
                    <ClipboardPaste size={16} /> Paste from Excel
                </Button>
            </div>

            {done && (
                <Card className="mb-4 flex flex-wrap items-center gap-2 border-success/40 p-4 text-sm">
                    <CheckCircle size={18} className="text-success" />
                    Recorded {done.length} expense{done.length === 1 ? '' : 's'}:
                    {done.slice(0, 12).map((d) => (
                        <Link key={d.journalEntryId} to={`/vouchers/${d.journalEntryId}`} className="font-mono text-primary hover:underline">{entryNo(d.entryNo)}</Link>
                    ))}
                    {done.length > 12 && <span>…</span>}
                    <Link to="/expenses" className="ml-2 text-primary hover:underline">See all expenses</Link>
                    <button type="button" className="ml-auto text-xs text-muted-foreground hover:underline" onClick={() => setDone(null)}>Dismiss</button>
                </Card>
            )}

            <Card className="p-4">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1260px] table-fixed text-sm">
                        <thead>
                            <tr className="text-xs text-muted-foreground">
                                <th className="w-8 min-w-8 px-1 py-2 text-left">#</th>
                                <th className="w-36 min-w-36 px-1 py-2 text-left">Date</th>
                                <th className="w-52 min-w-52 px-1 py-2 text-left">Spent on</th>
                                <th className="min-w-48 px-1 py-2 text-left">Description</th>
                                <th className="w-40 min-w-40 px-1 py-2 text-left">Vendor</th>
                                <th className="w-32 min-w-32 px-1 py-2 text-left">Project</th>
                                <th className="w-36 min-w-36 px-1 py-2 text-left">Paid by</th>
                                <th className="w-24 min-w-24 px-1 py-2 text-left">Bill no.</th>
                                <th className="w-28 min-w-28 px-1 py-2 text-right">Amount</th>
                                <th className="w-8" />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r, i) => {
                                const p = isUsed(r) ? rowProblem(r) : null;
                                return (
                                    <tr key={r.key} className="align-top">
                                        <td className={`px-1 py-3 text-xs ${p ? 'text-danger' : 'text-muted-foreground'}`} title={p ?? undefined}>{i + 1}</td>
                                        <td className="px-1 py-1">
                                            <TextField type="date" value={parseDate(r.date) ?? r.date} onChange={(e) => update(r.key, { date: e.target.value })} aria-label={`Row ${i + 1} date`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact
                                                value={r.accountId}
                                                onChange={(e) => update(r.key, { accountId: e.target.value, guessed: false })}
                                                options={sel(headOptions)}
                                                placeholder="Choose head"
                                                aria-label={`Row ${i + 1} spent on`}
                                                className={r.guessed ? 'ring-2 ring-warning/60' : ''}
                                            />
                                            {r.guessed && <p className="mt-0.5 text-xs text-warning">Guessed from the description: please check</p>}
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField value={r.description} onChange={(e) => update(r.key, { description: e.target.value })} placeholder="e.g. Diesel for generator" aria-label={`Row ${i + 1} description`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact
                                                value={r.vendorId}
                                                onChange={(e) => update(r.key, { vendorId: e.target.value, guessedVendor: false })}
                                                options={sel(vendorOptions)}
                                                placeholder="—"
                                                aria-label={`Row ${i + 1} vendor`}
                                                className={r.guessedVendor ? 'ring-2 ring-warning/60' : r.paidBy === 'credit' && !r.vendorId ? 'ring-2 ring-danger/50' : ''}
                                            />
                                            {r.guessedVendor && <p className="mt-0.5 text-xs text-warning">Guessed: please check</p>}
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.projectId} onChange={(e) => update(r.key, { projectId: e.target.value })} options={sel(projectOptions)} placeholder="—" aria-label={`Row ${i + 1} project`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.paidBy} onChange={(e) => update(r.key, { paidBy: e.target.value as PaidBy })} options={PAID_BY_OPTIONS} placeholder="" aria-label={`Row ${i + 1} paid by`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField value={r.billNo} onChange={(e) => update(r.key, { billNo: e.target.value })} aria-label={`Row ${i + 1} bill number`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField inputMode="decimal" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value.replace(/,/g, '') })} className="text-right" aria-label={`Row ${i + 1} amount`} />
                                        </td>
                                        <td className="px-1 py-3">
                                            <button type="button" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((x) => x.key !== r.key) : rs))} className="rounded p-1 text-muted-foreground hover:bg-danger/10 hover:text-danger" aria-label={`Remove row ${i + 1}`}>
                                                <Trash2 size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                        <tfoot>
                            <tr className="border-t border-border font-semibold">
                                <td />
                                <td className="px-1 py-3" colSpan={7}>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button type="button" variant="ghost" onClick={() => addRows(1)}><Plus size={16} className="mr-1" /> Add row</Button>
                                        <Button type="button" variant="ghost" onClick={() => addRows(10)}>+10 rows</Button>
                                        {owed > 0 && <span className="ml-auto text-xs font-normal text-muted-foreground">of which on credit: {formatAmount(owed)}</span>}
                                    </div>
                                </td>
                                <td className="px-1 py-3 text-right tabular-nums">{formatAmount(total)}</td>
                                <td />
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </Card>

            {byHead.length > 0 && (
                <Card className="mt-4 p-4">
                    <p className="mb-2 text-xs font-medium text-muted-foreground">Totals by head</p>
                    <div className="grid grid-cols-1 gap-x-8 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                        {byHead.map((h) => (
                            <div key={h.label} className="flex justify-between gap-4">
                                <span className="truncate">{h.label} <span className="text-xs text-muted-foreground">×{h.n}</span></span>
                                <span className="tabular-nums">{formatAmount(h.amount)}</span>
                            </div>
                        ))}
                    </div>
                </Card>
            )}

            {(problem || save.error) && <p role="alert" className="mt-4 text-sm text-danger">{problem || errorMessage(save.error)}</p>}

            <div className="mt-4 flex justify-end gap-3">
                <Button type="button" variant="secondary" onClick={() => navigate('/expenses')}>Cancel</Button>
                <Button type="button" onClick={submit} loading={save.isPending} disabled={!used.length}>
                    Record {used.length || ''} expense{used.length === 1 ? '' : 's'}{total ? ` · ${formatAmount(total)}` : ''}
                </Button>
            </div>

            <Modal isOpen={pasting} onClose={() => setPasting(false)} title="Paste rows from Excel" maxWidth="2xl">
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Copy the rows in Excel or Google Sheets and paste them here. Any column order works: a date, an amount and a description
                        are enough. A head (e.g. "Electricity Bills" or "5310"), vendor, project, and "Cash", "Bank" or "Credit" in a column are
                        picked up too. Where no head is named, one is guessed from the description and marked for you to check.
                    </p>
                    <Textarea rows={10} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={'08/12/2026\tDiesel for generator\t12,500\tCash\n08/12/2026\tCement 200 bags\t310,000\tCredit\tAl-Madina Builders'} />
                    <div className="flex gap-3 border-t border-border pt-4">
                        <Button type="button" variant="secondary" className="flex-1" onClick={() => setPasting(false)}>Cancel</Button>
                        <Button type="button" className="flex-1" onClick={applyPaste} disabled={!pasteText.trim()}>Add rows</Button>
                    </div>
                </div>
            </Modal>
        </DashboardLayout>
    );
};

export default BulkExpenses;
