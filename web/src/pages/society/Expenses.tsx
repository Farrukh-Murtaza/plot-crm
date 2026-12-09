import { useDeferredValue, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pencil, Plus, Receipt, Rows3, Search } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import {
    useBills, usePayBill, useProjects, useRecordBill, useSaveVendor, useVendors,
    type Bill, type BillFilters, type Vendor, type VendorInput,
} from '../../api/society';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { RecordExpenseForm } from '../../forms/RecordExpenseForm';
import { PayBillForm } from '../../forms/PayBillForm';
import { formatAmount } from '../../utils/accounting';
import { BillsTable } from './BillsTable';
import { ManageExpenseModal } from './ManageExpenseModal';

type Tab = 'bills' | 'vendors';

/** Bills and expenses, and the vendors they're owed to. */
export const Expenses = () => {
    const { can } = useAuth();
    const canWrite = can('expenses:write');
    const [search, setSearch] = useSearchParams();
    const tab: Tab = search.get('tab') === 'vendors' ? 'vendors' : 'bills';
    const setTab = (t: Tab) => setSearch((s) => { const n = new URLSearchParams(s); if (t === 'bills') n.delete('tab'); else n.set('tab', t); return n; }, { replace: true });
    const navigate = useNavigate();
    const [recording, setRecording] = useState(false);
    const record = useRecordBill();

    return (
        <DashboardLayout title="Expenses" icon={Receipt}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div role="tablist" className="flex gap-1 border-b border-border">
                    {(['bills', 'vendors'] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            role="tab"
                            aria-selected={tab === t}
                            onClick={() => setTab(t)}
                            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                        >
                            {t === 'bills' ? 'Bills & Expenses' : 'Vendors'}
                        </button>
                    ))}
                </div>
                {canWrite && tab === 'bills' && (
                    <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" className="flex items-center gap-2" onClick={() => navigate('/expenses/bulk')}>
                            <Rows3 size={18} /> Bulk Entry
                        </Button>
                        <Button className="flex items-center gap-2" onClick={() => setRecording(true)}>
                            <Plus size={18} /> Record Expense
                        </Button>
                    </div>
                )}
            </div>

            {tab === 'bills' ? <BillsTab canWrite={canWrite} /> : <VendorsTab canWrite={can('vendors:manage')} />}

            <Modal isOpen={recording} onClose={() => { record.reset(); setRecording(false); }} title="Record Expense" maxWidth="2xl">
                {recording && (
                    <RecordExpenseForm
                        onSave={(input) => record.mutate(input, { onSuccess: () => setRecording(false) })}
                        onCancel={() => { record.reset(); setRecording(false); }}
                        isLoading={record.isPending}
                        error={record.error ? errorMessage(record.error) : null}
                    />
                )}
            </Modal>
        </DashboardLayout>
    );
};

const BillsTab = ({ canWrite }: { canWrite: boolean }) => {
    const [filters, setFilters] = useState<BillFilters>({ page: 1 });
    const [search, setSearch] = useState('');
    const [paying, setPaying] = useState<Bill | null>(null);
    const [managing, setManaging] = useState<string | null>(null);
    const { data, isFetching, error } = useBills(filters);
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const pay = usePayBill();
    const set = (patch: Partial<BillFilters>) => setFilters((f) => ({ ...f, ...patch, page: patch.page ?? 1 }));
    const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

    return (
        <>
            <form
                className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_180px_180px_150px]"
                onSubmit={(e) => { e.preventDefault(); set({ q: search.trim() || undefined }); }}
            >
                <TextField
                    icon={Search}
                    placeholder="Description, bill no. or vendor (press Enter)"
                    value={search}
                    onChange={(e) => { setSearch(e.target.value); if (!e.target.value) set({ q: undefined }); }}
                    aria-label="Search expenses"
                />
                <Select
                    value={filters.vendorId ?? ''}
                    onChange={(e) => set({ vendorId: e.target.value || undefined })}
                    options={[{ value: '', label: 'All vendors' }, ...vendors.map((v) => ({ value: v.id, label: v.name }))]}
                    placeholder=""
                    aria-label="Vendor"
                />
                <Select
                    value={filters.projectId ?? ''}
                    onChange={(e) => set({ projectId: e.target.value || undefined })}
                    options={[{ value: '', label: 'All projects' }, ...projects.map((p) => ({ value: p.id, label: p.name }))]}
                    placeholder=""
                    aria-label="Project"
                />
                <Select
                    value={filters.status ?? ''}
                    onChange={(e) => set({ status: (e.target.value || undefined) as BillFilters['status'] })}
                    options={[{ value: '', label: 'Paid & unpaid' }, { value: 'unpaid', label: 'Still owed' }, { value: 'paid', label: 'Paid' }, { value: 'void', label: 'Voided' }]}
                    placeholder=""
                    aria-label="Status"
                />
            </form>

            {data && (
                <div className="mb-4 grid grid-cols-2 gap-4 sm:max-w-md">
                    <Card className="p-4">
                        <p className="text-xs text-muted-foreground">Total ({data.total} item{data.total === 1 ? '' : 's'})</p>
                        <p className="text-lg font-bold text-foreground tabular-nums">{formatAmount(data.totals.amount)}</p>
                    </Card>
                    <Card className="p-4">
                        <p className="text-xs text-muted-foreground">Still owed to vendors</p>
                        <p className="text-lg font-bold text-danger tabular-nums">{formatAmount(data.totals.balance)}</p>
                    </Card>
                </div>
            )}

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            <Card className={`overflow-hidden ${isFetching ? 'opacity-70' : ''}`}>
                <BillsTable bills={data?.items ?? []} onPay={canWrite ? setPaying : undefined} onManage={(b) => setManaging(b.id)} empty={data ? 'No expenses match.' : 'Loading…'} />
            </Card>
            {managing && <ManageExpenseModal billId={managing} onClose={() => setManaging(null)} />}

            {pages > 1 && (
                <div className="mt-4 flex items-center justify-end gap-2 text-sm">
                    <Button variant="secondary" disabled={filters.page <= 1} onClick={() => set({ page: filters.page - 1 })} aria-label="Previous page"><ChevronLeft size={16} /></Button>
                    <span className="text-muted-foreground">Page {filters.page} of {pages}</span>
                    <Button variant="secondary" disabled={filters.page >= pages} onClick={() => set({ page: filters.page + 1 })} aria-label="Next page"><ChevronRight size={16} /></Button>
                </div>
            )}

            <Modal isOpen={!!paying} onClose={() => { pay.reset(); setPaying(null); }} title="Pay Bill" maxWidth="lg">
                {paying && (
                    <PayBillForm
                        bill={paying}
                        onSave={(input) => pay.mutate({ id: paying.id, ...input }, { onSuccess: () => setPaying(null) })}
                        onCancel={() => { pay.reset(); setPaying(null); }}
                        isLoading={pay.isPending}
                        error={pay.error ? errorMessage(pay.error) : null}
                    />
                )}
            </Modal>
        </>
    );
};

type VendorShow = 'all' | 'owed' | 'paid' | 'none';
type VendorStatus = 'active' | 'inactive' | 'all';

const VENDOR_SHOW = [
    { value: 'all', label: 'All vendors' },
    { value: 'owed', label: 'We owe them money' },
    { value: 'paid', label: 'Have payments booked' },
    { value: 'none', label: 'Nothing booked yet' },
];
const VENDOR_STATUS = [
    { value: 'all', label: 'Any status' },
    { value: 'active', label: 'Active only' },
    { value: 'inactive', label: 'Inactive only' },
];

const VendorsTab = ({ canWrite }: { canWrite: boolean }) => {
    const { data: allVendors = [], isLoading, error } = useVendors();
    const [editing, setEditing] = useState<Vendor | 'new' | null>(null);
    const [q, setQ] = useState('');
    const query = useDeferredValue(q.trim().toLowerCase());
    const [category, setCategory] = useState('');
    const [show, setShow] = useState<VendorShow>('all');
    const [status, setStatus] = useState<VendorStatus>('all');

    const categories = useMemo(
        () => [...new Set(allVendors.map((v) => v.category?.trim()).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b)),
        [allVendors],
    );
    const vendors = useMemo(() => {
        const words = query.split(/\s+/).filter(Boolean);
        return allVendors.filter((v) => {
            if (status === 'active' && !v.isActive) return false;
            if (status === 'inactive' && v.isActive) return false;
            if (category && (v.category?.trim() ?? '') !== category) return false;
            if (show === 'owed' && !(Number(v.outstanding) > 0)) return false;
            if (show === 'paid' && !(Number(v.booked) > 0)) return false;
            if (show === 'none' && (Number(v.booked) > 0 || v.billCount > 0)) return false;
            if (!words.length) return true;
            const text = [v.name, v.phone, v.cnicNtn, v.category, v.address, v.notes].filter(Boolean).join(' ').toLowerCase();
            const digits = text.replace(/\D/g, '');
            // Every word must match; numbers also match phone / CNIC typed without dashes.
            return words.every((w) => text.includes(w) || (/^[\d-]+$/.test(w) && digits.includes(w.replace(/\D/g, ''))));
        });
    }, [allVendors, query, category, show, status]);
    const owed = vendors.reduce((s, v) => s + Number(v.outstanding), 0);
    const filtered = vendors.length !== allVendors.length;
    const clear = () => { setQ(''); setCategory(''); setShow('all'); setStatus('all'); };

    return (
        <>
            <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_12rem_13rem_12rem]">
                <TextField icon={Search} placeholder="Search name, phone, CNIC/NTN, category…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search vendors" />
                <Select value={category} onChange={(e) => setCategory(e.target.value)} options={categories.map((c) => ({ value: c, label: c }))} placeholder="All categories" aria-label="Category" />
                <Select value={show} onChange={(e) => setShow(e.target.value as VendorShow)} options={VENDOR_SHOW} placeholder="" aria-label="Show" />
                <Select value={status} onChange={(e) => setStatus(e.target.value as VendorStatus)} options={VENDOR_STATUS} placeholder="" aria-label="Status" />
            </div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-muted-foreground">
                    {filtered ? `${vendors.length} of ${allVendors.length}` : vendors.length} vendor{allVendors.length === 1 ? '' : 's'} · owed {filtered ? 'to these' : 'in total'}{' '}
                    <span className="font-medium text-danger">{formatAmount(owed)}</span>
                    {filtered && <button type="button" onClick={clear} className="ml-3 text-primary hover:underline">Clear filters</button>}
                </p>
                {canWrite && (
                    <Button variant="secondary" className="flex items-center gap-2" onClick={() => setEditing('new')}>
                        <Plus size={16} /> Add Vendor
                    </Button>
                )}
            </div>
            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}
            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-4 py-3 text-left">Vendor</th>
                                <th className="px-4 py-3 text-left">Category</th>
                                <th className="px-4 py-3 text-left">Phone</th>
                                <th className="px-4 py-3 text-right" title="Everything booked against this payee, on every head">Paid (all heads)</th>
                                <th className="px-4 py-3 text-right">Bills</th>
                                <th className="px-4 py-3 text-right">Billed</th>
                                <th className="px-4 py-3 text-right">Owed</th>
                                {canWrite && <th className="px-4 py-3" />}
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {vendors.map((v) => (
                                <tr key={v.id} className={`border-b border-border/50 ${v.isActive ? '' : 'opacity-60'}`}>
                                    <td className="px-4 py-2 font-medium text-foreground">
                                        <Link to={`/vendors/${v.id}`} className="hover:text-primary hover:underline">{v.name}</Link>
                                        {!v.isActive && <span className="ml-2 text-xs text-muted-foreground">(inactive)</span>}
                                        {v.cnicNtn && <p className="text-xs font-normal text-muted-foreground">CNIC/NTN {v.cnicNtn}</p>}
                                    </td>
                                    <td className="px-4 py-2 text-muted-foreground">{v.category ?? '—'}</td>
                                    <td className="px-4 py-2 text-muted-foreground">{v.phone ?? '—'}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">
                                        {Number(v.booked) ? <Link to={`/vendors/${v.id}`} className="text-primary hover:underline">{formatAmount(v.booked)}</Link> : '—'}
                                        {v.bookedCount > 0 && <p className="text-xs text-muted-foreground">{v.bookedCount} entr{v.bookedCount === 1 ? 'y' : 'ies'}</p>}
                                    </td>
                                    <td className="px-4 py-2 text-right tabular-nums">{v.billCount}</td>
                                    <td className="px-4 py-2 text-right tabular-nums">{formatAmount(v.billed)}</td>
                                    <td className={`px-4 py-2 text-right font-medium tabular-nums ${Number(v.outstanding) > 0 ? 'text-danger' : 'text-muted-foreground'}`}>
                                        {Number(v.outstanding) ? formatAmount(v.outstanding) : '—'}
                                    </td>
                                    {canWrite && (
                                        <td className="px-4 py-2 text-right">
                                            <button type="button" onClick={() => setEditing(v)} className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary" aria-label={`Edit ${v.name}`}>
                                                <Pencil size={16} />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                            {!isLoading && vendors.length === 0 && (
                                <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">
                                    {allVendors.length ? 'No vendor matches these filters.' : 'No vendors yet. Add the contractors and suppliers you buy from.'}
                                </td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
            <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add Vendor' : 'Edit Vendor'} maxWidth="lg">
                {editing && <VendorForm vendor={editing === 'new' ? null : editing} onDone={() => setEditing(null)} />}
            </Modal>
        </>
    );
};

const VendorForm = ({ vendor, onDone }: { vendor: Vendor | null; onDone: () => void }) => {
    const save = useSaveVendor();
    const [form, setForm] = useState<VendorInput>({
        name: vendor?.name ?? '', phone: vendor?.phone ?? '', cnicNtn: vendor?.cnicNtn ?? '',
        address: vendor?.address ?? '', category: vendor?.category ?? '', notes: vendor?.notes ?? '',
    });
    const field = (key: keyof Omit<VendorInput, 'isActive'>) => ({
        value: form[key] ?? '',
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
    });
    const clean = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                save.mutate(
                    {
                        id: vendor?.id,
                        input: {
                            name: form.name.trim(), phone: clean(form.phone), cnicNtn: clean(form.cnicNtn),
                            address: clean(form.address), category: clean(form.category), notes: clean(form.notes),
                        },
                    },
                    { onSuccess: onDone },
                );
            }}
        >
            <TextField label="Name" required {...field('name')} placeholder="e.g. Al-Madina Builders" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <TextField label="Category (optional)" {...field('category')} placeholder="Civil works, Electrical, Security…" />
                <TextField label="Phone (optional)" {...field('phone')} />
                <TextField label="CNIC / NTN (optional)" {...field('cnicNtn')} />
                <TextField label="Address (optional)" {...field('address')} />
            </div>
            <TextField label="Notes (optional)" {...field('notes')} />
            {save.error && <p role="alert" className="text-sm text-danger">{errorMessage(save.error)}</p>}
            <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                {vendor && (
                    <Button
                        type="button"
                        variant="ghost"
                        onClick={() => save.mutate({ id: vendor.id, input: { ...form, name: form.name.trim(), isActive: !vendor.isActive } }, { onSuccess: onDone })}
                    >
                        {vendor.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                )}
                <div className="flex flex-1 justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onDone}>Cancel</Button>
                    <Button type="submit" loading={save.isPending}>Save</Button>
                </div>
            </div>
        </form>
    );
};

export default Expenses;
