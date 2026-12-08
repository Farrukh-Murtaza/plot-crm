import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRightLeft, BookOpen, Check, Printer } from 'lucide-react';
import { useAuth } from '../../auth/useAuth';
import type { ReclassifyState } from './VoucherForm';
import { MoveLinesModal } from './MoveLinesModal';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, TextField } from '../../components/ui';
import { useLedger } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { formatDate } from '../../utils/helper';
import { entryNo, formatAmount, SOURCE_LABELS, thisFiscalYear, thisMonth, TYPE_LABELS, voucherHref } from '../../utils/accounting';

/** One posting account: opening balance, every line in the period with a running balance, closing balance. */
export const AccountLedger = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const canMove = useAuth().can('journal:write');
    const [search] = useSearchParams();
    const [range, setRange] = useState<{ from?: string; to?: string }>(() => ({ from: search.get('from') ?? undefined, to: search.get('to') ?? undefined }));
    const { data, isLoading, error, isFetching } = useLedger(id, range);
    const account = data?.account;
    const [uncheckedOnly, setUncheckedOnly] = useState(false);
    const rows = uncheckedOnly ? data?.rows.filter((r) => !r.checkedAt) : data?.rows;
    const checkedCount = data ? data.rows.filter((r) => r.checkedAt).length : 0;
    const context = { accountId: id, from: range.from, to: range.to, unchecked: uncheckedOnly || undefined };
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [moving, setMoving] = useState(false);
    const selectedRows = useMemo(() => (data?.rows ?? []).filter((r) => selected.has(r.lineId)), [data, selected]);
    const selectedNet = selectedRows.reduce((s, r) => s + Number(r.debit) - Number(r.credit), 0);
    const allShown = !!rows?.length && rows.every((r) => selected.has(r.lineId));
    const toggle = (lineId: string) => setSelected((s) => { const n = new Set(s); if (n.has(lineId)) n.delete(lineId); else n.add(lineId); return n; });
    const toggleAll = () => setSelected(allShown ? new Set() : new Set(rows?.map((r) => r.lineId)));
    /** Extra leading column for the selection boxes. */
    const sel = canMove ? 1 : 0;

    const presets = [
        { label: 'This month', ...thisMonth() },
        { label: 'This fiscal year', ...thisFiscalYear() },
        { label: 'All time', from: undefined, to: undefined },
    ];

    return (
        <DashboardLayout
            title={account ? `${account.code} ${account.name}` : 'Ledger'}
            icon={BookOpen}
            onBack={() => navigate('/accounts')}
            actions={
                <button type="button" onClick={() => window.print()} className="rounded-lg p-2 hover:bg-muted" aria-label="Print ledger" title="Print">
                    <Printer size={18} className="text-muted-foreground" />
                </button>
            }
        >
            {account && (
                <p className="mb-6 text-sm text-muted-foreground">
                    {TYPE_LABELS[account.type]} account · normal balance on the {account.normalBalance.toLowerCase()} side
                    {account.description ? ` · ${account.description}` : ''}
                </p>
            )}

            <div className="mb-4 flex flex-col gap-3 print:hidden md:flex-row md:items-end">
                <TextField label="From" type="date" value={range.from ?? ''} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value || undefined }))} />
                <TextField label="To" type="date" value={range.to ?? ''} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value || undefined }))} />
                <div className="flex flex-wrap gap-2">
                    {presets.map((p) => (
                        <Button key={p.label} type="button" variant="secondary" onClick={() => setRange({ from: p.from, to: p.to })}>
                            {p.label}
                        </Button>
                    ))}
                </div>
                {data && data.rows.length > 0 && (
                    <label className="flex items-center gap-2 text-sm text-muted-foreground md:ml-auto md:pb-2" title="Show only vouchers not yet ticked as checked">
                        <input type="checkbox" checked={uncheckedOnly} onChange={(e) => setUncheckedOnly(e.target.checked)} className="h-4 w-4 accent-primary" />
                        Unchecked only
                        <span className="text-xs">({checkedCount} of {data.rows.length} checked)</span>
                    </label>
                )}
            </div>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            {canMove && selectedRows.length > 0 && (
                <Card className="sticky top-2 z-10 mb-4 flex flex-wrap items-center gap-3 border-primary/40 p-3 text-sm print:hidden">
                    <span><span className="font-semibold">{selectedRows.length}</span> selected · {formatAmount(Math.abs(selectedNet))}</span>
                    <Button type="button" onClick={() => setMoving(true)} className="flex items-center gap-1">
                        <ArrowRightLeft size={14} /> Move to another head…
                    </Button>
                    <button type="button" onClick={() => setSelected(new Set())} className="text-xs text-muted-foreground hover:underline">Clear</button>
                </Card>
            )}

            <Card className={`overflow-hidden ${isFetching ? 'opacity-70' : ''}`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                {canMove && (
                                    <th className="w-8 px-2 py-3 print:hidden">
                                        <input type="checkbox" checked={allShown} onChange={toggleAll} className="h-4 w-4 accent-primary" aria-label="Select all lines shown" title="Select all lines shown, to move them to another head" />
                                    </th>
                                )}
                                <th className="w-8 px-2 py-3" title="Checked while tallying"><Check size={14} className="mx-auto" /></th>
                                <th className="px-4 py-3 text-left">Date</th>
                                <th className="px-4 py-3 text-left">Voucher</th>
                                <th className="px-4 py-3 text-left">Description</th>
                                <th className="px-4 py-3 text-right">Debit</th>
                                <th className="px-4 py-3 text-right">Credit</th>
                                <th className="px-4 py-3 text-right">Balance</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={7 + sel} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {data && (
                                <tr className="border-b border-border bg-muted/40 font-medium">
                                    <td className="px-4 py-2" colSpan={6 + sel}>
                                        Opening balance{range.from ? ` on ${formatDate(range.from)}` : ''}
                                    </td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(data.openingBalance)}</td>
                                </tr>
                            )}
                            {rows?.map((r, i) => (
                                <tr key={`${r.entryId}-${i}`} className={`border-b border-border/50 hover:bg-muted/30 ${selected.has(r.lineId) ? 'bg-primary/5' : ''}`}>
                                    {canMove && (
                                        <td className="px-2 py-2 text-center print:hidden">
                                            <input type="checkbox" checked={selected.has(r.lineId)} onChange={() => toggle(r.lineId)} className="h-4 w-4 accent-primary" aria-label={`Select ${entryNo(r.entryNo)}`} />
                                        </td>
                                    )}
                                    <td className="px-2 py-2 text-center">{r.checkedAt && <Check size={14} className="mx-auto text-success" aria-label="Checked" />}</td>
                                    <td className="whitespace-nowrap px-4 py-2">{formatDate(day(r.date)!)}</td>
                                    <td className="whitespace-nowrap px-4 py-2">
                                        <Link to={voucherHref(r.entryId, context)} className="font-mono text-primary hover:underline">{entryNo(r.entryNo)}</Link>
                                        <p className="text-xs text-muted-foreground">{SOURCE_LABELS[r.sourceType]}</p>
                                    </td>
                                    <td className="px-4 py-2">
                                        {r.description}
                                        {r.reference && <span className="ml-1 text-xs text-muted-foreground">({r.reference})</span>}
                                        {r.vendor && (
                                            <Link to={`/vendors/${r.vendor.id}`} className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary hover:underline">{r.vendor.name}</Link>
                                        )}
                                        {r.memo && r.memo !== r.description && <span className="block text-xs text-muted-foreground">{r.memo}</span>}
                                        {canMove && account && (
                                            <button
                                                type="button"
                                                className="ml-2 inline-flex items-center gap-1 rounded px-1 text-xs text-primary hover:underline print:hidden"
                                                title="Post a voucher that moves this amount to the right account"
                                                onClick={() => {
                                                    const state: ReclassifyState = {
                                                        reclassify: {
                                                            accountId: account.id,
                                                            accountLabel: `${account.code} ${account.name}`,
                                                            amount: Number(r.debit) ? r.debit : r.credit,
                                                            side: Number(r.debit) ? 'debit' : 'credit',
                                                            entryNo: entryNo(r.entryNo),
                                                            description: r.description,
                                                            vendorId: r.vendor?.id,
                                                        },
                                                    };
                                                    navigate('/vouchers/new', { state });
                                                }}
                                            >
                                                <ArrowRightLeft size={12} /> Move
                                            </button>
                                        )}
                                    </td>
                                    <td className="px-4 py-2 text-right tabular-nums">{Number(r.debit) ? formatAmount(r.debit) : ''}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{Number(r.credit) ? formatAmount(r.credit) : ''}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(r.balance)}</td>
                                </tr>
                            ))}
                            {rows && rows.length === 0 && (
                                <tr><td colSpan={7 + sel} className="py-6 text-center text-muted-foreground">
                                    {uncheckedOnly && data?.rows.length ? 'Everything in this period is checked.' : 'Nothing posted in this period.'}
                                </td></tr>
                            )}
                            {data && (
                                <tr className="bg-muted/40 font-semibold">
                                    <td className="px-4 py-2" colSpan={6 + sel}>Closing balance{range.to ? ` on ${formatDate(range.to)}` : ''}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(data.closingBalance)}</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {moving && account && (
                <MoveLinesModal account={account} lines={selectedRows} onClose={() => setMoving(false)} onDone={() => { setMoving(false); setSelected(new Set()); }} />
            )}
        </DashboardLayout>
    );
};

export default AccountLedger;
