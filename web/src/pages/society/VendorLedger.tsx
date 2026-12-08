import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Check, Printer, UserRound } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, TextField } from '../../components/ui';
import { useVendorLedger } from '../../api/society';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { formatDate } from '../../utils/helper';
import { entryNo, formatAmount, thisFiscalYear, thisMonth, voucherHref } from '../../utils/accounting';

/**
 * A payee's party ledger: everything paid to one contractor or supplier,
 * across every head (Masjid, Roads, File Work…), with a total per head.
 */
export const VendorLedger = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [range, setRange] = useState<{ from?: string; to?: string }>({});
    const { data, isLoading, error, isFetching } = useVendorLedger(id, range);
    const vendor = data?.vendor;
    const context = { vendorId: id, from: range.from, to: range.to };

    const presets = [
        { label: 'This month', ...thisMonth() },
        { label: 'This fiscal year', ...thisFiscalYear() },
        { label: 'All time', from: undefined, to: undefined },
    ];

    return (
        <DashboardLayout
            title={vendor?.name ?? 'Party ledger'}
            icon={UserRound}
            onBack={() => navigate('/expenses?tab=vendors')}
            actions={
                <button type="button" onClick={() => window.print()} className="rounded-lg p-2 hover:bg-muted" aria-label="Print ledger" title="Print">
                    <Printer size={18} className="text-muted-foreground" />
                </button>
            }
        >
            {vendor && (
                <p className="mb-6 text-sm text-muted-foreground">
                    Party ledger{vendor.category ? ` · ${vendor.category}` : ''}{vendor.phone ? ` · ${vendor.phone}` : ''}
                    {vendor.notes ? ` · ${vendor.notes}` : ''}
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
            </div>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            {data && data.heads.length > 0 && (
                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Card className="p-4">
                        <p className="text-xs text-muted-foreground">Total paid</p>
                        <p className="text-xl font-semibold tabular-nums text-foreground">{formatAmount(data.total)}</p>
                        <p className="text-xs text-muted-foreground">{data.rows.length} entr{data.rows.length === 1 ? 'y' : 'ies'}</p>
                    </Card>
                    {data.heads.map((h) => (
                        <Link key={h.account.id} to={`/accounts/${h.account.id}`} className="block">
                            <Card className="h-full p-4 transition-colors hover:border-primary/50">
                                <p className="truncate text-xs text-muted-foreground">{h.account.code} {h.account.name}</p>
                                <p className="text-xl font-semibold tabular-nums text-foreground">{formatAmount(h.amount)}</p>
                                <p className="text-xs text-muted-foreground">{h.count} entr{h.count === 1 ? 'y' : 'ies'}</p>
                            </Card>
                        </Link>
                    ))}
                </div>
            )}

            <Card className={`overflow-hidden ${isFetching ? 'opacity-70' : ''}`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="w-8 px-2 py-3" title="Checked while tallying"><Check size={14} className="mx-auto" /></th>
                                <th className="px-4 py-3 text-left">Date</th>
                                <th className="px-4 py-3 text-left">Voucher</th>
                                <th className="px-4 py-3 text-left">Description</th>
                                <th className="px-4 py-3 text-left">Head</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3 text-right">Running total</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {data?.rows.map((r, i) => (
                                <tr key={`${r.entryId}-${i}`} className="border-b border-border/50 hover:bg-muted/30">
                                    <td className="px-2 py-2 text-center">{r.checkedAt && <Check size={14} className="mx-auto text-success" aria-label="Checked" />}</td>
                                    <td className="whitespace-nowrap px-4 py-2">{formatDate(day(r.date)!)}</td>
                                    <td className="whitespace-nowrap px-4 py-2">
                                        <Link to={voucherHref(r.entryId, context)} className="font-mono text-primary hover:underline">{entryNo(r.entryNo)}</Link>
                                    </td>
                                    <td className="px-4 py-2">
                                        {r.description}
                                        {r.memo && <p className="text-xs text-muted-foreground">{r.memo}</p>}
                                    </td>
                                    <td className="px-4 py-2 text-muted-foreground">
                                        <Link to={`/accounts/${r.account.id}`} className="hover:text-primary hover:underline">{r.account.code} {r.account.name}</Link>
                                        {r.project && <p className="text-xs">{r.project.name}</p>}
                                    </td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(r.amount)}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(r.balance)}</td>
                                </tr>
                            ))}
                            {data && data.rows.length === 0 && (
                                <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">Nothing booked against this payee in this period.</td></tr>
                            )}
                            {data && data.rows.length > 0 && (
                                <tr className="bg-muted/40 font-semibold">
                                    <td className="px-4 py-2" colSpan={5}>Total</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(data.total)}</td>
                                    <td />
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </DashboardLayout>
    );
};

export default VendorLedger;
