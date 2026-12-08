import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, ClipboardPaste, HandCoins, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, Textarea, TextField } from '../../components/ui';
import { usePropertyList, useRecordBulkPayments } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { getSettings } from '../../data/settings';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '../../constants/payment';
import { newReceiptNo, todayISO } from '../../utils/helper';
import { formatAmount } from '../../utils/accounting';
import { isMoney, matchOption, parseAmount, parseDate, parseTsv, type MatchOption } from '../../utils/bulk';

interface Row {
    key: number;
    date: string;
    propertyId: string;
    type: string;
    method: string;
    receiptNo: string;
    amount: string;
    notes: string;
}

let nextKey = 1;
const blank = (date: string, method = 'cash'): Row => ({
    key: nextKey++, date, propertyId: '', type: 'installment', method, receiptNo: '', amount: '', notes: '',
});

const METHOD_WORDS: [RegExp, string][] = [[/cheque|chq|check/i, 'cheque'], [/online|easypaisa|jazz/i, 'online'], [/bank|transfer|ibft/i, 'bank_transfer'], [/^cash$/i, 'cash']];

/**
 * The day's collections: many plot payments at once (or pasted from Excel),
 * each posted exactly like a single payment, all or nothing.
 */
export const BulkReceipts = () => {
    const { data: plots = [] } = usePropertyList();
    const record = useRecordBulkPayments();
    const prefix = getSettings().receiptPrefix;
    const [rows, setRows] = useState<Row[]>(() => Array.from({ length: 5 }, () => blank(todayISO())));
    const [pasting, setPasting] = useState(false);
    const [pasteText, setPasteText] = useState('');
    const [problem, setProblem] = useState<string | null>(null);
    const [done, setDone] = useState<{ row: number; id: string; receiptNo: string }[] | null>(null);

    const plotLabel = (p: (typeof plots)[number]) => `Plot ${p.block ? `${p.block}-` : ''}${p.number}${p.owner ? ` · ${p.owner.name}` : ' · no owner'}`;
    const plotOptions: MatchOption[] = useMemo(
        () =>
            [...plots]
                .sort((a, b) => Number(!a.owner) - Number(!b.owner) || a.number.localeCompare(b.number, undefined, { numeric: true }))
                .map((p) => ({ value: p.id, label: plotLabel(p), keys: [p.number, `${p.block}${p.number}`, `${p.block}-${p.number}`] })),
        [plots], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const ownerOptions: MatchOption[] = useMemo(
        () => plots.filter((p) => p.owner).map((p) => ({ value: p.id, label: p.owner!.name })),
        [plots],
    );
    const plotById = useMemo(() => new Map(plots.map((p) => [p.id, p])), [plots]);

    const used = rows.filter((r) => r.propertyId || r.amount);
    const rowProblem = (r: Row) =>
        !parseDate(r.date) ? 'date' :
        !r.propertyId ? 'choose a plot' :
        !plotById.get(r.propertyId)?.owner ? 'this plot has no owner' :
        !isMoney(r.amount) ? 'amount' : null;
    const total = used.reduce((s, r) => s + (isMoney(r.amount) ? Number(r.amount) : 0), 0);
    const byMethod = PAYMENT_METHODS.map((m) => ({
        label: m.label,
        amount: used.filter((r) => r.method === m.value && isMoney(r.amount)).reduce((s, r) => s + Number(r.amount), 0),
    })).filter((m) => m.amount);

    const update = (key: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
    const addRows = (n: number) =>
        setRows((rs) => {
            const last = rs[rs.length - 1];
            return [...rs, ...Array.from({ length: n }, () => blank(last?.date ?? todayISO(), last?.method))];
        });

    const applyPaste = () => {
        const parsed: Row[] = [];
        for (const cells of parseTsv(pasteText)) {
            const row = blank(todayISO());
            const leftover: string[] = [];
            let dated = false;
            for (const cell of cells) {
                if (!cell) continue;
                const date = !dated && parseDate(cell);
                if (date) { row.date = date; dated = true; continue; }
                // A short number or "Plot 12" is a plot; larger numbers are amounts.
                const plotLike = /^plot\s*#?\s*/i.test(cell) || /^[a-z]?-?\d{1,3}[a-z]?$/i.test(cell);
                const plot = !row.propertyId && plotLike && matchOption(cell.replace(/^plot\s*#?\s*/i, ''), plotOptions);
                if (plot) { row.propertyId = plot; continue; }
                const amount = !row.amount && /^[\d,.\s]+$|^rs/i.test(cell) && parseAmount(cell);
                if (amount) { row.amount = amount; continue; }
                const method = METHOD_WORDS.find(([re]) => re.test(cell));
                if (method && cell.length < 20) { row.method = method[1]; if (/\d/.test(cell)) leftover.push(cell); continue; }
                const owner = !row.propertyId && matchOption(cell, ownerOptions);
                if (owner) { row.propertyId = owner; continue; }
                if (!row.receiptNo && /^[a-z]{0,4}-?\d[\d-]{2,}$/i.test(cell)) { row.receiptNo = cell; continue; }
                leftover.push(cell);
            }
            row.notes = leftover.join(' · ').slice(0, 300);
            if (dated || row.amount) parsed.push(row);
        }
        if (!parsed.length) { setProblem('Nothing to paste: each line needs at least a date or an amount.'); return; }
        setRows((rs) => [...rs.filter((r) => r.propertyId || r.amount), ...parsed]);
        setPasteText('');
        setPasting(false);
        setProblem(null);
    };

    const submit = () => {
        if (!used.length) { setProblem('Fill in at least one row.'); return; }
        const bad = used.map((r, i) => [i, rowProblem(r)] as const).find(([, p]) => p);
        if (bad) { setProblem(`Row ${bad[0] + 1}: ${bad[1]}.`); return; }
        setProblem(null);
        const typeLabel = (t: string) => PAYMENT_TYPES.find((x) => x.value === t)?.label ?? 'Payment';
        // Automatic receipt numbers, never repeating one already in this batch.
        const taken = new Set(used.map((r) => r.receiptNo.trim().toLowerCase()).filter(Boolean));
        const autoNo = () => {
            let no = newReceiptNo(prefix);
            while (taken.has(no.toLowerCase())) no = newReceiptNo(prefix);
            taken.add(no.toLowerCase());
            return no;
        };
        record.mutate(
            used.map((r) => ({
                propertyId: r.propertyId,
                date: parseDate(r.date)!,
                amount: r.amount.trim(),
                receiptNo: r.receiptNo.trim() || autoNo(),
                type: r.type,
                method: r.method,
                description: typeLabel(r.type),
                notes: r.notes.trim() || undefined,
            })),
            {
                onSuccess: (res) => {
                    setDone(res.posted);
                    const last = used[used.length - 1]!;
                    setRows(Array.from({ length: 5 }, () => blank(last.date, last.method)));
                },
            },
        );
    };

    return (
        <DashboardLayout title="Day's Collections" icon={HandCoins}>
            <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <p className="max-w-3xl text-sm text-muted-foreground">
                    Record many plot payments at once. Each row is posted exactly like a single payment (receipt, owner's ledger, plot balance),
                    and nothing is saved unless every row is right. Leave the receipt no. empty to number it automatically.
                </p>
                <Button variant="secondary" className="flex shrink-0 items-center gap-2" onClick={() => setPasting(true)}>
                    <ClipboardPaste size={16} /> Paste from Excel
                </Button>
            </div>

            {done && (
                <Card className="mb-4 flex flex-wrap items-center gap-2 border-success/40 p-4 text-sm">
                    <CheckCircle size={18} className="text-success" />
                    Recorded {done.length} payment{done.length === 1 ? '' : 's'}:
                    {done.slice(0, 12).map((d) => (
                        <Link key={d.id} to={`/payments/${d.id}/receipt`} className="font-mono text-primary hover:underline">{d.receiptNo}</Link>
                    ))}
                    {done.length > 12 && <span>…</span>}
                    <button type="button" className="ml-auto text-xs text-muted-foreground hover:underline" onClick={() => setDone(null)}>Dismiss</button>
                </Card>
            )}

            <Card className="p-4">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-sm">
                        <thead>
                            <tr className="text-xs text-muted-foreground">
                                <th className="w-8 px-1 py-2 text-left">#</th>
                                <th className="w-40 px-1 py-2 text-left">Date</th>
                                <th className="min-w-64 px-1 py-2 text-left">Plot · owner</th>
                                <th className="w-36 px-1 py-2 text-left">Type</th>
                                <th className="w-36 px-1 py-2 text-left">Method</th>
                                <th className="w-40 px-1 py-2 text-left">Receipt no.</th>
                                <th className="min-w-40 px-1 py-2 text-left">Notes</th>
                                <th className="w-32 px-1 py-2 text-right">Amount</th>
                                <th className="w-8" />
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((r, i) => {
                                const p = r.propertyId || r.amount ? rowProblem(r) : null;
                                return (
                                    <tr key={r.key} className="align-top">
                                        <td className={`px-1 py-3 text-xs ${p ? 'text-danger' : 'text-muted-foreground'}`} title={p ?? undefined}>{i + 1}</td>
                                        <td className="px-1 py-1">
                                            <TextField type="date" value={parseDate(r.date) ?? r.date} onChange={(e) => update(r.key, { date: e.target.value })} aria-label={`Row ${i + 1} date`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.propertyId} onChange={(e) => update(r.key, { propertyId: e.target.value })} options={plotOptions} placeholder="Choose plot" aria-label={`Row ${i + 1} plot`} />
                                            {p === 'this plot has no owner' && <p className="mt-0.5 text-xs text-danger">No owner: book the plot first</p>}
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.type} onChange={(e) => update(r.key, { type: e.target.value })} options={[...PAYMENT_TYPES]} placeholder="" aria-label={`Row ${i + 1} type`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <Select compact value={r.method} onChange={(e) => update(r.key, { method: e.target.value })} options={[...PAYMENT_METHODS]} placeholder="" aria-label={`Row ${i + 1} method`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField value={r.receiptNo} onChange={(e) => update(r.key, { receiptNo: e.target.value })} placeholder="Automatic" aria-label={`Row ${i + 1} receipt no.`} />
                                        </td>
                                        <td className="px-1 py-1">
                                            <TextField value={r.notes} onChange={(e) => update(r.key, { notes: e.target.value })} placeholder="Cheque no., month…" aria-label={`Row ${i + 1} notes`} />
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
                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button type="button" variant="ghost" onClick={() => addRows(1)}><Plus size={16} className="mr-1" /> Add row</Button>
                                        <Button type="button" variant="ghost" onClick={() => addRows(10)}>+10 rows</Button>
                                        <span className="ml-auto text-xs font-normal text-muted-foreground">
                                            {byMethod.map((m) => `${m.label} ${formatAmount(m.amount)}`).join(' · ')}
                                        </span>
                                    </div>
                                </td>
                                <td className="px-1 py-3 text-right tabular-nums">{formatAmount(total)}</td>
                                <td />
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </Card>

            {(problem || record.error) && <p role="alert" className="mt-4 text-sm text-danger">{problem || errorMessage(record.error)}</p>}

            <div className="mt-4 flex justify-end">
                <Button type="button" onClick={submit} loading={record.isPending} disabled={!used.length}>
                    Record {used.length || ''} payment{used.length === 1 ? '' : 's'}{total ? ` · ${formatAmount(total)}` : ''}
                </Button>
            </div>

            <Modal isOpen={pasting} onClose={() => setPasting(false)} title="Paste collections from Excel" maxWidth="2xl">
                <div className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                        Copy the rows and paste them here, in any column order. A plot number ("12" or "Plot 12") or the owner's name, an amount and
                        a date are enough. "Cheque", "Bank" or "Online" in a column sets the method; a receipt number is kept if there is one.
                    </p>
                    <Textarea rows={10} value={pasteText} onChange={(e) => setPasteText(e.target.value)} placeholder={'08/12/2026\tPlot 12\t50,000\tcash\n08/12/2026\t45\t25,000\tcheque\tChq 123456'} />
                    <div className="flex gap-3 border-t border-border pt-4">
                        <Button type="button" variant="secondary" className="flex-1" onClick={() => setPasting(false)}>Cancel</Button>
                        <Button type="button" className="flex-1" onClick={applyPaste} disabled={!pasteText.trim()}>Add rows</Button>
                    </div>
                </div>
            </Modal>
        </DashboardLayout>
    );
};

export default BulkReceipts;
