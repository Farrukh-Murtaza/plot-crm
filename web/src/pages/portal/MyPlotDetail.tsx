import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Building2, CalendarClock, Download, FileText, Printer } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { PaymentStatusBadge, PropertyStatusBadge } from '../../components/badges';
import { fetchMyDocument, useMyPlot, type SharedDocument } from '../../api/portal';
import { errorMessage } from '../../api/client';
import { day, num } from '../../api/mappers';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { InstallmentScheduleCard } from '../properties/PropertyDetailPage/InstallmentScheduleCard';
import { formatCurrency, formatDate } from '../../utils/helper';
import { monthName } from '../../utils/accounting';
import { plotName } from '../../utils/plot';
import { PortalLayout } from './PortalLayout';
import { SlipDownload } from './SlipDownload';

const DUES_STYLE = { paid: 'text-success', partial: 'text-warning', unpaid: 'text-danger' } as const;
const DUES_LABEL = { paid: 'Paid', partial: 'Part paid', unpaid: 'Unpaid' } as const;

/** One of the customer's plots: price and progress, schedule, payments, dues and shared documents. */
export const MyPlotDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { data: p, isLoading, error } = useMyPlot(id);

    if (isLoading) return <FullPageSpinner />;

    const total = num(p?.summary.totalAmount);
    const paid = num(p?.summary.totalPaid);
    const pct = total ? Math.min(Math.round((paid / total) * 100), 100) : 0;
    const dues = p?.dues;
    const duesBalance = num(dues?.balance);

    return (
        <PortalLayout title={p ? plotName(p) : 'My Plot'} icon={Building2} onBack={() => navigate('/portal')}>
            {!p ? (
                <p className="text-danger">Couldn't load this plot: {errorMessage(error)}</p>
            ) : (
                <div className="space-y-6">
                    <Card className="p-6">
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                            <div>
                                <div className="flex items-center gap-3">
                                    <h2 className="text-xl font-bold text-foreground">{plotName(p)} · {p.size} Marla</h2>
                                    <PropertyStatusBadge status={p.status} />
                                </div>
                                <p className="mt-1 text-sm text-muted-foreground">
                                    {[p.street && `Street ${p.street}`, p.isCorner && 'Corner', p.isParkFace && 'Park facing', p.project?.name].filter(Boolean).join(' · ') || ' '}
                                </p>
                                {p.ownership && <p className="text-sm text-muted-foreground">Registered to you on {formatDate(day(p.ownership.registeredAt)!)}</p>}
                            </div>
                            <Link to={`/portal/plots/${p.id}/statement`} target="_blank">
                                <Button variant="secondary"><Printer size={16} className="mr-2" /> Account Statement</Button>
                            </Link>
                        </div>
                        {total > 0 && (
                            <>
                                <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
                                    <Fig label="Total price" value={formatCurrency(total)} />
                                    <Fig label="Paid" value={formatCurrency(paid)} tone="success" />
                                    <Fig label="Remaining" value={formatCurrency(num(p.summary.pendingAmount))} />
                                    <Fig
                                        label="Next installment"
                                        value={p.summary.nextDue ? formatCurrency(num(p.summary.nextDue.amount)) : '—'}
                                        sub={p.summary.nextDue ? `due ${formatDate(day(p.summary.nextDue.date)!)}` : undefined}
                                    />
                                </div>
                                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-border">
                                    <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">{pct}% paid</p>
                                {!!p.summary.overdueInstallments && (
                                    <p className="mt-3 text-sm font-medium text-danger">
                                        {p.summary.overdueInstallments} installment{p.summary.overdueInstallments === 1 ? ' is' : 's are'} overdue.
                                    </p>
                                )}
                            </>
                        )}
                    </Card>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                        <div className="space-y-6 lg:col-span-2">
                            {p.summary.schedule && p.summary.schedule.length > 0 && <InstallmentScheduleCard schedule={p.summary.schedule} />}

                            <Card className="p-6">
                                <h2 className="mb-4 text-lg font-semibold text-foreground">Payments on this plot</h2>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="border-b border-border text-xs text-muted-foreground">
                                                <th className="px-3 py-2 text-left">Date</th>
                                                <th className="px-3 py-2 text-left">Description</th>
                                                <th className="px-3 py-2 text-left">Receipt</th>
                                                <th className="px-3 py-2 text-right">Amount</th>
                                                <th className="px-3 py-2 text-center">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {p.payments.map((pay) => (
                                                <tr key={pay.id} className="border-b border-border/50">
                                                    <td className="whitespace-nowrap px-3 py-2">{formatDate(day(pay.date)!)}</td>
                                                    <td className="px-3 py-2">{pay.description}</td>
                                                    <td className="px-3 py-2 font-mono">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            {pay.receiptNo}
                                                            {pay.canViewReceipt && (
                                                                <Link
                                                                    to={`/portal/payments/${pay.id}/receipt`}
                                                                    target="_blank"
                                                                    className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                                                    title="Print receipt"
                                                                    aria-label={`Print receipt ${pay.receiptNo}`}
                                                                >
                                                                    <Printer size={14} />
                                                                </Link>
                                                            )}
                                                            {pay.canViewReceipt && <SlipDownload payment={pay} />}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2 text-right font-medium">{formatCurrency(num(pay.amount))}</td>
                                                    <td className="px-3 py-2 text-center"><PaymentStatusBadge status={pay.status} /></td>
                                                </tr>
                                            ))}
                                            {p.payments.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-muted-foreground">No payments yet.</td></tr>}
                                        </tbody>
                                    </table>
                                </div>
                            </Card>
                        </div>

                        <div className="space-y-6">
                            {dues && dues.months.length > 0 && (
                                <Card className="p-6">
                                    <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                                        <CalendarClock size={16} className="text-primary" /> Monthly Dues
                                    </h2>
                                    <p className={`text-2xl font-bold tabular-nums ${duesBalance > 0 ? 'text-danger' : 'text-success'}`}>
                                        {duesBalance > 0 ? formatCurrency(duesBalance) : duesBalance < 0 ? `${formatCurrency(-duesBalance)} advance` : 'All paid'}
                                    </p>
                                    {duesBalance > 0 && <p className="mb-3 text-xs text-muted-foreground">{dues.unpaidMonths} month{dues.unpaidMonths === 1 ? '' : 's'} unpaid</p>}
                                    <ul className="mt-3 space-y-1.5 text-sm">
                                        {[...dues.months].reverse().slice(0, 12).map((m) => (
                                            <li key={m.id} className="flex justify-between">
                                                <span>{monthName(m.period)}</span>
                                                <span className="tabular-nums">
                                                    {formatCurrency(num(m.amount))} <span className={`ml-2 text-xs ${DUES_STYLE[m.status]}`}>{DUES_LABEL[m.status]}</span>
                                                </span>
                                            </li>
                                        ))}
                                    </ul>
                                </Card>
                            )}
                            <DocumentsCard documents={p.documents} />
                        </div>
                    </div>
                </div>
            )}
        </PortalLayout>
    );
};

const Fig = ({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'success' }) => (
    <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-lg font-bold tabular-nums ${tone === 'success' ? 'text-success' : 'text-foreground'}`}>{value}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
);

/** Documents the office shared, e.g. the allotment letter. Fetched with the login token, then saved. */
const DocumentsCard = ({ documents }: { documents: SharedDocument[] }) => {
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const download = async (doc: SharedDocument) => {
        setBusy(doc.id);
        setError(null);
        try {
            const url = URL.createObjectURL(await fetchMyDocument(doc.id));
            const a = document.createElement('a');
            a.href = url;
            a.download = doc.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 60_000);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(null);
        }
    };

    return (
        <Card className="p-6">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground">
                <FileText size={16} className="text-primary" /> Documents
            </h2>
            {documents.length === 0 && <p className="text-sm text-muted-foreground">The office hasn't shared any documents for this plot yet.</p>}
            <ul className="space-y-2">
                {documents.map((doc) => (
                    <li key={doc.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted p-2">
                        <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">{doc.name}</p>
                            <p className="text-xs text-muted-foreground">{doc.type} · {formatDate(day(doc.uploadedAt)!)}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => void download(doc)}
                            disabled={busy === doc.id}
                            className="rounded p-2 text-muted-foreground hover:bg-primary/10 hover:text-primary disabled:opacity-50"
                            aria-label={`Download ${doc.name}`}
                        >
                            <Download size={16} />
                        </button>
                    </li>
                ))}
            </ul>
            {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </Card>
    );
};

export default MyPlotDetail;
