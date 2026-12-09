import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, FileSpreadsheet, Printer, Undo2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, TextField, Textarea } from '../../components/ui';
import { useAccounts, useCheckVoucher, usePrefetchVoucher, useReverseVoucher, useVoucher, useVoucherNeighbors } from '../../api/accounting';
import { useProjects, useVendors } from '../../api/society';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { useSettings } from '../../data/settings';
import { formatDate, formatDateTime, todayISO } from '../../utils/helper';
import { contextFromSearch, entryNo, formatAmount, SOURCE_LABELS } from '../../utils/accounting';
import { FullPageSpinner } from '../../auth/RequireAuth';

const REVERSIBLE = ['MANUAL', 'OPENING'];

export const VoucherDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { can } = useAuth();
    const settings = useSettings();
    const { data: v, isLoading, error, isPlaceholderData } = useVoucher(id);
    const reverse = useReverseVoucher();
    const [reversing, setReversing] = useState(false);
    const [date, setDate] = useState(todayISO);
    const [reason, setReason] = useState('');

    // The list this voucher was opened from (an account ledger, a payee, a work…), so Previous / Next stay inside it.
    const [search] = useSearchParams();
    const context = useMemo(() => contextFromSearch(search), [search]);
    const { data: nav } = useVoucherNeighbors(id, context);
    const check = useCheckVoucher();
    const prefetch = usePrefetchVoucher();
    const canCheck = can('journal:check');
    const { data: accounts = [] } = useAccounts();
    const { data: vendors = [] } = useVendors();
    const { data: projects = [] } = useProjects();
    const listLabel = useMemo(() => {
        const account = context.accountId && accounts.find((a) => a.id === context.accountId);
        const vendor = context.vendorId && vendors.find((x) => x.id === context.vendorId);
        const project = context.projectId && projects.find((x) => x.id === context.projectId);
        const base = account ? `${account.code} ${account.name}` : vendor ? vendor.name : project ? project.name
            : context.sourceType ? SOURCE_LABELS[context.sourceType as keyof typeof SOURCE_LABELS] ?? 'this list' : 'all vouchers';
        return context.unchecked ? `${base} (unchecked)` : base;
    }, [context, accounts, vendors, projects]);

    const go = (target: { id: string } | null | undefined) => {
        if (target) navigate(`/vouchers/${target.id}${search.size ? `?${search}` : ''}`, { replace: true });
    };

    useEffect(() => {
        if (nav?.next) void prefetch(nav.next.id);
        if (nav?.prev) void prefetch(nav.prev.id);
    }, [nav?.next, nav?.prev]); // eslint-disable-line react-hooks/exhaustive-deps

    // ← / → step through the list, unless typing in a field or a dialog is open.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement;
            if (reversing || e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (e.key === 'ArrowLeft') go(nav?.prev);
            else if (e.key === 'ArrowRight') go(nav?.next);
            else return;
            e.preventDefault();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    if (isLoading) return <FullPageSpinner />;

    const toggleChecked = (andNext: boolean) => {
        if (!v) return;
        check.mutate({ id: v.id, checked: andNext ? true : !v.checkedAt }, { onSuccess: () => { if (andNext) go(nav?.next); } });
    };

    const totalDebit = v?.lines.reduce((s, l) => s + Number(l.debit), 0) ?? 0;
    const totalCredit = v?.lines.reduce((s, l) => s + Number(l.credit), 0) ?? 0;
    const canReverse = v && can('journal:reverse') && v.status === 'POSTED' && REVERSIBLE.includes(v.sourceType);

    return (
        <DashboardLayout
            title={v ? entryNo(v.entryNo) : 'Voucher'}
            icon={FileSpreadsheet}
            onBack={() => navigate(-1)}
            actions={
                <button type="button" onClick={() => window.print()} className="rounded-lg p-2 hover:bg-muted" aria-label="Print voucher" title="Print">
                    <Printer size={18} className="text-muted-foreground" />
                </button>
            }
        >
            {!v ? (
                <p className="text-danger">Couldn't load this voucher: {errorMessage(error)}</p>
            ) : (
                <>
                    <div className="mb-4 flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="secondary" disabled={!nav?.prev} onClick={() => go(nav?.prev)} title="Previous voucher (←)" aria-label="Previous voucher">
                                <ChevronLeft size={16} className="mr-1" /> Previous
                            </Button>
                            <Button type="button" variant="secondary" disabled={!nav?.next} onClick={() => go(nav?.next)} title="Next voucher (→)" aria-label="Next voucher">
                                Next <ChevronRight size={16} className="ml-1" />
                            </Button>
                            {nav && (
                                <span className="text-sm text-muted-foreground">
                                    {nav.position ? <><span className="font-medium text-foreground">{nav.position}</span> of {nav.total}</> : `${nav.total} left`} in {listLabel}
                                </span>
                            )}
                        </div>
                        {canCheck && (
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    variant={v.checkedAt ? 'secondary' : 'ghost'}
                                    onClick={() => toggleChecked(false)}
                                    loading={check.isPending}
                                    className={v.checkedAt ? 'text-success' : ''}
                                    title={v.checkedAt ? 'Ticked as checked. Click to untick.' : 'Tick as checked against the audit / bank'}
                                >
                                    <Check size={16} className="mr-1" /> {v.checkedAt ? 'Checked' : 'Mark checked'}
                                </Button>
                                {nav?.next && (
                                    <Button type="button" onClick={() => toggleChecked(true)} disabled={check.isPending} title="Tick as checked and open the next voucher">
                                        Check &amp; next <ChevronRight size={16} className="ml-1" />
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>
                    {check.error && <p role="alert" className="mb-4 text-sm text-danger print:hidden">{errorMessage(check.error)}</p>}

                    <Card className={`p-6 print:border-0 print:p-0 print:shadow-none ${isPlaceholderData ? 'opacity-60' : ''}`}>
                        <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row">
                            <div>
                                <p className="hidden text-lg font-bold print:block">{settings.companyName}</p>
                                <h2 className="text-xl font-bold text-foreground">
                                    {v.sourceType === 'MANUAL' ? 'Journal Voucher' : SOURCE_LABELS[v.sourceType]}
                                </h2>
                                <p className="mt-1 text-foreground">{v.description}</p>
                                {v.reference && <p className="text-sm text-muted-foreground">Reference: {v.reference}</p>}
                            </div>
                            <div className="text-sm sm:text-right">
                                <p className="font-mono text-lg font-semibold text-foreground">{entryNo(v.entryNo)}</p>
                                <p className="text-muted-foreground">{formatDate(day(v.date)!)}</p>
                                {v.status === 'REVERSED' && (
                                    <p className="mt-1 inline-block rounded bg-danger/10 px-2 py-0.5 text-danger">
                                        Reversed{v.reversedBy && <> by <Link className="underline" to={`/vouchers/${v.reversedBy.id}`}>{entryNo(v.reversedBy.entryNo)}</Link></>}
                                    </p>
                                )}
                                {v.reversalOf && (
                                    <p className="mt-1 text-muted-foreground">
                                        Reverses <Link className="text-primary underline" to={`/vouchers/${v.reversalOf.id}`}>{entryNo(v.reversalOf.entryNo)}</Link>
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border text-xs text-muted-foreground">
                                        <th className="px-3 py-2 text-left">Account</th>
                                        <th className="px-3 py-2 text-left">Party / Plot / Work</th>
                                        <th className="px-3 py-2 text-left">Memo</th>
                                        <th className="px-3 py-2 text-right">Debit</th>
                                        <th className="px-3 py-2 text-right">Credit</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {v.lines.map((l) => (
                                        <tr key={l.id} className="border-b border-border/50">
                                            <td className="px-3 py-2">
                                                <Link to={`/accounts/${l.account.id}`} className="hover:text-primary hover:underline">
                                                    <span className="font-mono text-muted-foreground">{l.account.code}</span> {l.account.name}
                                                </Link>
                                            </td>
                                            <td className="px-3 py-2 text-muted-foreground">
                                                {l.vendor && <Link to={`/vendors/${l.vendor.id}`} className="text-primary hover:underline">{l.vendor.name}</Link>}
                                                {l.vendor && (l.person || l.property || l.project) && ' · '}
                                                {[l.person?.name, l.property && `Plot ${l.property.block ? `${l.property.block}-` : ''}${l.property.number}`, l.project?.name].filter(Boolean).join(' · ')}
                                                {!l.vendor && !l.person && !l.property && !l.project && '—'}
                                            </td>
                                            <td className="px-3 py-2 text-muted-foreground">{l.memo ?? ''}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{Number(l.debit) ? formatAmount(l.debit) : ''}</td>
                                            <td className="px-3 py-2 text-right tabular-nums">{Number(l.credit) ? formatAmount(l.credit) : ''}</td>
                                        </tr>
                                    ))}
                                    <tr className="font-semibold">
                                        <td className="px-3 py-2" colSpan={3}>Total</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{formatAmount(totalDebit)}</td>
                                        <td className="px-3 py-2 text-right tabular-nums">{formatAmount(totalCredit)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-10 grid grid-cols-3 gap-6 text-center text-xs text-muted-foreground">
                            <div className="border-t border-border pt-1">Prepared by{v.createdByName ? `: ${v.createdByName}` : ''}</div>
                            <div className="border-t border-border pt-1">
                                Checked by{v.checkedBy ? `: ${v.checkedBy}` : ''}
                                {v.checkedAt && <span className="block">{formatDateTime(v.checkedAt)}</span>}
                            </div>
                            <div className="border-t border-border pt-1">Approved by</div>
                        </div>
                    </Card>

                    {v.status === 'POSTED' && !REVERSIBLE.includes(v.sourceType) && v.sourceType !== 'REVERSAL' && (
                        <p className="mt-4 text-sm text-muted-foreground print:hidden">
                            This voucher was posted automatically. To correct it, change the payment, sale or transfer it came from.
                        </p>
                    )}

                    {canReverse && (
                        <div className="mt-4 print:hidden">
                            <Button variant="secondary" onClick={() => setReversing(true)}>
                                <Undo2 size={16} className="mr-2" /> Reverse this voucher
                            </Button>
                        </div>
                    )}

                    <Modal isOpen={reversing} onClose={() => setReversing(false)} title={`Reverse ${entryNo(v.entryNo)}`} maxWidth="md">
                        <form
                            className="space-y-4"
                            onSubmit={(e) => {
                                e.preventDefault();
                                reverse.mutate(
                                    { id: v.id, date, reason: reason.trim() },
                                    { onSuccess: (rev) => { setReversing(false); navigate(`/vouchers/${rev.id}`); } },
                                );
                            }}
                        >
                            <p className="text-sm text-muted-foreground">
                                Posts a new voucher with every debit and credit swapped. Both stay in the books, so the history is kept.
                            </p>
                            <TextField label="Reversal date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
                            <Textarea label="Reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Posted to the wrong account" required />
                            {reverse.error && <p role="alert" className="text-sm text-danger">{errorMessage(reverse.error)}</p>}
                            <div className="flex gap-3 border-t border-border pt-4">
                                <Button type="button" variant="secondary" className="flex-1" onClick={() => setReversing(false)}>Cancel</Button>
                                <Button type="submit" variant="danger" className="flex-1" loading={reverse.isPending}>Reverse</Button>
                            </div>
                        </form>
                    </Modal>
                </>
            )}
        </DashboardLayout>
    );
};

export default VoucherDetail;
