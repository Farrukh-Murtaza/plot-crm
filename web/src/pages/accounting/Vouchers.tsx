import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Rows3, Search } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Select, TextField } from '../../components/ui';
import { useVouchers, type JournalSource, type VoucherFilters } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { formatDate } from '../../utils/helper';
import { entryNo, formatAmount, SOURCE_LABELS, voucherHref } from '../../utils/accounting';

const TYPE_OPTIONS = [
    { value: 'all', label: 'All types' },
    ...(Object.entries(SOURCE_LABELS) as [JournalSource, string][]).map(([value, label]) => ({ value, label })),
];

/** Every journal voucher, manual and automatic, newest first. */
export const Vouchers = () => {
    const { can } = useAuth();
    const navigate = useNavigate();
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState<VoucherFilters>({ page: 1 });
    const { data, isLoading, isFetching, error } = useVouchers(filters);
    const set = (patch: Partial<VoucherFilters>) => setFilters((f) => ({ ...f, ...patch, page: patch.page ?? 1 }));
    const href = (id: string) => voucherHref(id, { sourceType: filters.sourceType, from: filters.from, to: filters.to });
    const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    return (
        <DashboardLayout title="Vouchers" icon={FileSpreadsheet}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                    {data ? `${data.total} voucher${data.total === 1 ? '' : 's'}` : 'Loading…'} · payments, transfers and cancellations post here automatically.
                </p>
                {can('journal:write') && (
                    <div className="flex gap-2">
                        <Button variant="secondary" className="flex items-center gap-2" onClick={() => navigate('/vouchers/bulk')} title="Enter many cash-book payments at once, or paste them from Excel">
                            <Rows3 size={18} /> Bulk Cash Book
                        </Button>
                        <Button className="flex items-center gap-2" onClick={() => navigate('/vouchers/new')}>
                            <Plus size={18} /> New Voucher
                        </Button>
                    </div>
                )}
            </div>

            <form
                className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_200px_170px_170px]"
                onSubmit={(e) => {
                    e.preventDefault();
                    set({ q: search.trim() || undefined });
                }}
            >
                <TextField
                    icon={Search}
                    placeholder="Voucher no., description or reference (press Enter)"
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        if (!e.target.value) set({ q: undefined });
                    }}
                    aria-label="Search vouchers"
                />
                <Select
                    value={filters.sourceType ?? 'all'}
                    onChange={(e) => set({ sourceType: e.target.value === 'all' ? undefined : e.target.value })}
                    options={TYPE_OPTIONS}
                    placeholder=""
                    aria-label="Voucher type"
                />
                <TextField type="date" value={filters.from ?? ''} onChange={(e) => set({ from: e.target.value || undefined })} aria-label="From date" />
                <TextField type="date" value={filters.to ?? ''} onChange={(e) => set({ to: e.target.value || undefined })} aria-label="To date" />
            </form>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            <Card className={`overflow-hidden ${isFetching ? 'opacity-70' : ''}`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-4 py-3 text-left">Voucher</th>
                                <th className="px-4 py-3 text-left">Date</th>
                                <th className="px-4 py-3 text-left">Description</th>
                                <th className="px-4 py-3 text-left">Type</th>
                                <th className="px-4 py-3 text-right">Amount</th>
                                <th className="px-4 py-3 text-left">Posted by</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {data?.items.map((v) => {
                                const amount = v.lines.reduce((s, l) => s + Number(l.debit), 0);
                                return (
                                    <tr
                                        key={v.id}
                                        className="cursor-pointer border-b border-border/50 hover:bg-muted/30"
                                        onClick={() => navigate(href(v.id))}
                                    >
                                        <td className="whitespace-nowrap px-4 py-2">
                                            <Link to={href(v.id)} className="font-mono text-primary hover:underline" onClick={(e) => e.stopPropagation()}>
                                                {entryNo(v.entryNo)}
                                            </Link>
                                            {v.status === 'REVERSED' && (
                                                <span className="ml-2 rounded bg-danger/10 px-1.5 py-0.5 text-xs text-danger">Reversed</span>
                                            )}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-2">{formatDate(day(v.date)!)}</td>
                                        <td className="px-4 py-2">
                                            {v.description}
                                            {v.reference && <span className="ml-1 text-xs text-muted-foreground">({v.reference})</span>}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{SOURCE_LABELS[v.sourceType]}</td>
                                        <td className="px-4 py-2 text-right tabular-nums">{formatAmount(amount)}</td>
                                        <td className="px-4 py-2 text-muted-foreground">{v.createdByName ?? '—'}</td>
                                    </tr>
                                );
                            })}
                            {data && data.items.length === 0 && (
                                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No vouchers match.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {pages > 1 && (
                <div className="mt-4 flex items-center justify-end gap-2 text-sm">
                    <Button variant="secondary" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })} aria-label="Previous page">
                        <ChevronLeft size={16} />
                    </Button>
                    <span className="text-muted-foreground">Page {filters.page} of {pages}</span>
                    <Button variant="secondary" disabled={filters.page >= pages} onClick={() => set({ page: filters.page + 1 })} aria-label="Next page">
                        <ChevronRight size={16} />
                    </Button>
                </div>
            )}
        </DashboardLayout>
    );
};

export default Vouchers;
