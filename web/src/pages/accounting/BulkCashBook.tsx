import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle, ClipboardPaste, FileSpreadsheet, Plus, Rows3, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, Textarea, TextField } from '../../components/ui';
import { useAccounts, usePostCashBook } from '../../api/accounting';
import { useProjects, useVendors } from '../../api/society';
import { errorMessage } from '../../api/client';
import { todayISO } from '../../utils/helper';
import { entryNo, formatAmount } from '../../utils/accounting';
import { guessOption, isExactOption, isMoney, matchOption, parseAmount, parseDate, parseTsv, pickByName, sampleDate, type MatchOption } from '../../utils/bulk';
import { downloadWorkbook } from '../../utils/xlsx';
import { isSpendAccount } from '../../utils/expenses';

interface Row {
    key: number;
    date: string;
    paidFromId: string;
    accountId: string;
    projectId: string;
    vendorId: string;
    description: string;
    reference: string;
    amount: string;
    /** Set when the head was guessed from the detail, so it gets a second look. */
    guessed?: boolean;
    /** Same for the payee. */
    guessedPayee?: boolean;
}

let nextKey = 1;
const blank = (date: string, paidFromId: string): Row => ({
    key: nextKey++, date, paidFromId, accountId: '', projectId: '', vendorId: '', description: '', reference: '', amount: '',
});

/** Cash / bank accounts money is paid from: the 11xx posting accounts. */
const isPaidFrom = (code: string) => code.startsWith('11');

/**
 * The cash book, many payments at once: one row per payment out, as in the
 * audit book. Rows can be pasted from Excel. Posting makes one voucher per
 * row, all or nothing.
 */
export const BulkCashBook = () => {
    const navigate = useNavigate();
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const post = usePostCashBook();

    const postable = useMemo(() => accounts.filter((a) => !a.isGroup && a.isActive), [accounts]);
    const cashId = postable.find((a) => a.code === '1110')?.id ?? '';
    const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 5 }, () => blank(todayISO(), '')));
    const [pasting, setPasting] = useState(false);
    const [pasteText, setPasteText] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [done, setDone] = useState<{ row: number; id: string; entryNo: number }[] | null>(null);

    const headOptions: MatchOption[] = useMemo(
        () => postable.filter((a) => !isPaidFrom(a.code)).map((a) => ({ value: a.id, label: `${a.code} ${a.name}`, keys: [a.code, a.name] })),
        [postable],
    );
    const paidFromOptions: MatchOption[] = useMemo(
        () => postable.filter((a) => isPaidFrom(a.code)).map((a) => ({ value: a.id, label: `${a.code} ${a.name}`, keys: [a.code, a.name] })),
        [postable],
    );
    const vendorOptions: MatchOption[] = useMemo(() => vendors.filter((v) => v.isActive).map((v) => ({ value: v.id, label: v.name })), [vendors]);
    const projectOptions: MatchOption[] = useMemo(() => projects.map((p) => ({ value: p.id, label: p.name })), [projects]);
    /** Account names without the code, for guessing a head from the detail. */
    const headNames = useMemo(() => postable.filter((a) => !isPaidFrom(a.code)).map((a) => ({ value: a.id, label: a.name })), [postable]);

    const paidFromOf = (r: Row) => r.paidFromId || cashId;
    const used = rows.filter((r) => r.accountId || r.amount || r.description.trim());
    const rowProblem = (r: Row) =>
        !parseDate(r.date) ? 'date' :
        !r.accountId ? 'choose a head' :
        !paidFromOf(r) ? 'choose paid from' :
        !r.description.trim() ? 'write the detail' :
        !isMoney(r.amount) ? 'amount' : null;
    const total = used.reduce((s, r) => s + (isMoney(r.amount) ? Number(r.amount) : 0), 0);
    const byHead = useMemo(() => {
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
    }, [used, headOptions]);

    const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    const addRows = (n: number) =>
        setRows((rs) => {
            const last = rs[rs.length - 1];
            return [...rs, ...Array.from({ length: n }, () => blank(last?.date ?? todayISO(), last?.paidFromId ?? ''))];
        });

    /** Every cell is recognised by what it looks like, so column order doesn't matter. */
    const applyPaste = () => {
        const parsed: Row[] = [];
        for (const cells of parseTsv(pasteText)) {
            const row = blank(todayISO(), '');
            const leftover: string[] = [];
            /** Head / payee names: used as the detail only when the row has no text of its own. */
            const named: string[] = [];
            let dated = false;
            for (const cell of cells) {
                if (!cell) continue;
                const date = !dated && parseDate(cell);
                if (date) { row.date = date; dated = true; continue; }
                const amount = !row.amount && /^[\d,.\s]+$|^rs/i.test(cell) && parseAmount(cell);
                if (amount) { row.amount = amount; continue; }
                const paidFrom = !row.paidFromId && (/^(cash|bank|\d{4}$)/i.test(cell) || isExactOption(cell, paidFromOptions)) && matchOption(cell, paidFromOptions);
                if (paidFrom) { row.paidFromId = paidFrom; continue; }
                const head = !row.accountId && matchOption(cell, headOptions);
                if (head) { row.accountId = head; if (!/^\d{4}$/.test(cell)) named.push(cell); continue; }
                const vendor = !row.vendorId && matchOption(cell, vendorOptions);
                if (vendor) { row.vendorId = vendor; named.push(cell); continue; }
                const project = !row.projectId && matchOption(cell, projectOptions);
                if (project) { row.projectId = project; continue; }
                leftover.push(cell);
            }
            row.description = (leftover.length ? leftover : named).join(' · ').slice(0, 300);
            if (!row.accountId && row.description) {
                const guess = guessOption(row.description, headNames);
                if (guess) { row.accountId = guess; row.guessed = true; }
            }
            if (!row.vendorId && row.description) {
                const guess = guessOption(row.description, vendorOptions);
                if (guess) { row.vendorId = guess; row.guessedPayee = true; }
            }
            // A header line ("Date  Detail  Amount") has neither a date nor an amount.
            if (dated || row.amount) parsed.push(row);
        }
        if (!parsed.length) { setProblem('Nothing to paste: each line needs at least a date or an amount.'); return; }
        setRows((rs) => [...rs.filter((r) => r.accountId || r.amount || r.description.trim()), ...parsed]);
        setPasteText('');
        setPasting(false);
        setProblem(null);
    };

    const submit = () => {
        const bad = used.map((r, i) => [i, rowProblem(r)] as const).find(([, p]) => p);
        if (!used.length) { setProblem('Fill in at least one row.'); return; }
        if (bad) { setProblem(`Row ${bad[0] + 1}: ${bad[1]}.`); return; }
        setProblem(null);
        post.mutate(
            used.map((r) => ({
                date: parseDate(r.date)!,
                accountId: r.accountId,
                paidFromId: paidFromOf(r),
                amount: r.amount.trim(),
                description: r.description.trim(),
                reference: r.reference.trim() || undefined,
                projectId: r.projectId || undefined,
                vendorId: r.vendorId || undefined,
            })),
            {
                onSuccess: (res) => {
                    setDone(res.posted);
                    const last = used[used.length - 1]!;
                    setRows(Array.from({ length: 5 }, () => blank(last.date, last.paidFromId)));
                },
            },
        );
    };

    /** A sample workbook: example rows using this office's own accounts and payees, plus the lists to pick from. */
    const downloadSample = () => {
        const heads = postable.filter((a) => !isPaidFrom(a.code));
        const froms = postable.filter((a) => isPaidFrom(a.code));
        const label = (a?: { code: string; name: string }) => (a ? `${a.code} ${a.name}` : '');
        // Examples only use spending heads (expenses, development works), never a liability or receivable.
        const spend = heads.filter(isSpendAccount);
        const head = (...names: RegExp[]) => label(pickByName(spend, names, spend.find((a) => a.type === 'EXPENSE')));
        const cash = label(froms.find((a) => a.code === '1110') ?? froms[0]);
        const bank = label(pickByName(froms, [/bank/i], froms.find((a) => a.code !== '1110')));
        const active = vendors.filter((v) => v.isActive);
        const payee = (i: number) => active[i % Math.max(active.length, 1)]?.name ?? '';
        const work = projects[0]?.name ?? '';
        downloadWorkbook('cash-book-sample', [
            {
                name: 'Cash book',
                header: ['Date', 'Paid from', 'Head', 'Detail', 'Payee', 'Work', 'Amount'],
                rows: [
                    [sampleDate(3), bank, head(/^electricity bill/i, /electric/i), 'Electricity bill November', '', '', 41180],
                    [sampleDate(3), cash, head(/^roads?$/i, /development|works/i), 'Road work, running payment', payee(0), work, 50000],
                    [sampleDate(2), cash, head(/security/i, /salar/i), 'Guards salary November', '', '', 35000],
                    [sampleDate(2), cash, head(/refresh/i, /misc/i), 'Tea and refreshments for visitors', '', '', 1800],
                    [sampleDate(1), bank, head(/earth|filling|matti/i, /development|works/i), 'Matti 40 trolleys', payee(1), work, 120000],
                    [sampleDate(1), cash, head(/^bank charges/i, /misc/i), 'Cheque book charges', '', '', 300],
                ],
            },
            {
                name: 'How to fill',
                header: ['Column', 'What to write'],
                rows: [
                    ['Date', 'Like 08 Dec 2026 or 08/12/2026 (day first).'],
                    ['Paid from', `Where the money came out of: "${cash || 'Cash'}" or a bank, as on the Paid from sheet. "Cash" or "Bank" alone works too; empty means cash in hand.`],
                    ['Head', 'What it was spent on, by code and/or name, e.g. "5310 Electricity Bills". See the Heads sheet. Leave empty to have one guessed from the detail.'],
                    ['Detail', 'What the payment was for. Needed on every row.'],
                    ['Payee', 'Optional: the contractor or supplier paid, as on the Payees sheet.'],
                    ['Work', 'Optional: the project, as on the Work sheet.'],
                    ['Amount', 'In rupees, e.g. 50000 or 50,000.'],
                    ['', ''],
                    ['How to use', 'Replace the example rows with yours, select them in Excel (without the header), copy, and paste into "Paste from Excel" on the Cash Book Entry page. Check the rows, then press Post.'],
                ],
            },
            { name: 'Heads', header: ['Code', 'Name'], rows: heads.map((a) => [a.code, a.name]) },
            { name: 'Paid from', header: ['Code', 'Name'], rows: froms.map((a) => [a.code, a.name]) },
            { name: 'Payees', header: ['Name', 'Category'], rows: active.map((v) => [v.name, v.category ?? '']) },
            { name: 'Work', header: ['Project'], rows: projects.map((p) => [p.name]) },
        ]);
    };

    const sel = (opts: MatchOption[]) => opts.map((o) => ({ value: o.value, label: o.label }));

    return (
        <DashboardLayout title="Cash Book: Bulk Entry" icon={Rows3} onBack={() => navigate('/vouchers')}>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="max-w-3xl text-sm text-muted-foreground">
                    One row per payment, as in the cash book. Each row becomes its own voucher (debit the head, credit cash or bank), and
                    nothing is posted unless every row is right. Paste rows straight from Excel: dates, amounts, heads and payees are recognised by name.
                </p>
                <div className="flex shrink-0 flex-wrap gap-2">
                    <Button variant="ghost" className="flex items-center gap-2" onClick={downloadSample} title="An Excel sheet with example rows, your heads, cash / bank accounts, payees and works">
                        <FileSpreadsheet size={16} /> Sample sheet
                    </Button>
                    <Button variant="secondary" className="flex items-center gap-2" onClick={() => setPasting(true)}>
                        <ClipboardPaste size={16} /> Paste from Excel
                    </Button>
                </div>
            </div>

            {done && (
                <Card className="mb-4 flex flex-wrap items-center gap-2 border-success/40 p-4 text-sm">
                    <CheckCircle size={18} className="text-success" />
                    Posted {done.length} voucher{done.length === 1 ? '' : 's'}:
                    {done.slice(0, 12).map((d) => (
                        <Link key={d.id} to={`/vouchers/${d.id}?source=MANUAL`} className="font-mono text-primary hover:underline">{entryNo(d.entryNo)}</Link>
                    ))}
                    {done.length > 12 && <span>…</span>}
                    <button type="button" className="ml-auto text-xs text-muted-foreground hover:underline" onClick={() => setDone(null)}>Dismiss</button>
                </Card>
            )}

            <Card className="p-4">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1100px] text-sm">
                        <thead>
                            <tr className="text-xs text-muted-foreground">
                                <th className="w-8 px-1 py-2 text-left">#</th>
                                <th className="w-40 px-1 py-2 text-left">Date</th>
                                <th className="w-44 px-1 py-2 text-left">Paid from</th>
                                <th className="min-w-56 px-1 py-2 text-left">Head</th>
                                <th className="min-w-56 px-1 py-2 text-left">Detail</th>
                                <th className="w-44 px-1 py-2 text-left">Payee</th>
                                <th className="w-40 px-1 py-2 text-left">Work</th>
                                <th className="w-32 px-1 py-2 text-right">Amount</th>
                                <th className="w-8" />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r, i) => {
                                const isUsed = !!(r.accountId || r.amount || r.description.trim());
                                const p = isUsed ? rowProblem(r) : null;
                                return (
                                    <tr key={r.key} className="align-top">
                                        <td className={`px-1 py-3 text-xs ${p ? 'text-danger' : 'text-muted-foreground'}`} title={p ?? undefined}>{i + 1}</td>
                                        <td className="px-1 py-1">
                                            <TextField type="date" value={parseDate(r.date) ?? r.date} onChange={(e) => update(r.key, { date: e.target.value })} aria-label={`Row ${i + 1} date`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={paidFromOf(r)} onChange={(e) => update(r.key, { paidFromId: e.target.value })} options={sel(paidFromOptions)} placeholder="" aria-label={`Row ${i + 1} paid from`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact
                                                value={r.accountId}
                                                onChange={(e) => update(r.key, { accountId: e.target.value, guessed: false })}
                                                options={sel(headOptions)}
                                                placeholder="Choose head"
                                                aria-label={`Row ${i + 1} head`}
                                                className={r.guessed ? 'ring-2 ring-warning/60' : ''}
                                            />
                                            {r.guessed && <p className="mt-0.5 text-xs text-warning">Guessed from the detail: please check</p>}
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField value={r.description} onChange={(e) => update(r.key, { description: e.target.value })} placeholder="e.g. Electricity bill Nov" aria-label={`Row ${i + 1} detail`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact
                                                value={r.vendorId}
                                                onChange={(e) => update(r.key, { vendorId: e.target.value, guessedPayee: false })}
                                                options={sel(vendorOptions)}
                                                placeholder="—"
                                                aria-label={`Row ${i + 1} payee`}
                                                className={r.guessedPayee ? 'ring-2 ring-warning/60' : ''}
                                            />
                                            {r.guessedPayee && <p className="mt-0.5 text-xs text-warning">Guessed: please check</p>}
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.projectId} onChange={(e) => update(r.key, { projectId: e.target.value })} options={sel(projectOptions)} placeholder="—" aria-label={`Row ${i + 1} work`} />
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
                                <td className="px-1 py-3" colSpan={6}>
                                    <div className="flex gap-2">
                                        <Button type="button" variant="ghost" onClick={() => addRows(1)}><Plus size={16} className="mr-1" /> Add row</Button>
                                        <Button type="button" variant="ghost" onClick={() => addRows(10)}>+10 rows</Button>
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

            {(problem || post.error) && <p role="alert" className="mt-4 text-sm text-danger">{problem || errorMessage(post.error)}</p>}

            <div className="mt-4 flex justify-end gap-3">
                <Button type="button" variant="secondary" onClick={() => navigate('/vouchers')}>Cancel</Button>
                <Button type="button" onClick={submit} loading={post.isPending} disabled={!used.length}>
                    Post {used.length || ''} voucher{used.length === 1 ? '' : 's'}{total ? ` · ${formatAmount(total)}` : ''}
                </Button>
            </div>

            <Modal isOpen={pasting} onClose={() => setPasting(false)} title="Paste rows from Excel" maxWidth="2xl">
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Copy the rows in Excel or Google Sheets and paste them here. Any column order works: a date, an amount, and the detail are
                        enough. A head (e.g. "Electricity Bills" or "5310"), payee ("Jaffar Thekedar"), work ("Masjid") or "Bank" in a column is
                        picked up too. Where no head is named, one is guessed from the detail and marked for you to check.
                    </p>
                    <p className="text-sm">
                        Not sure how to lay it out?{' '}
                        <button type="button" onClick={downloadSample} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                            <FileSpreadsheet size={14} /> Download the sample sheet
                        </button>
                        , fill it in, and copy the rows from there.
                    </p>
                    <Textarea rows={10} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={'08/12/2026\tElectricity bill Nov\t41,180\n08/12/2026\tJaffar Thekedar\t50,000\tGeneral Development Works'} />
                    <div className="flex gap-3 border-t border-border pt-4">
                        <Button type="button" variant="secondary" className="flex-1" onClick={() => setPasting(false)}>Cancel</Button>
                        <Button type="button" className="flex-1" onClick={applyPaste} disabled={!pasteText.trim()}>Add rows</Button>
                    </div>
                </div>
            </Modal>
        </DashboardLayout>
    );
};

export default BulkCashBook;
