import { Link } from 'react-router-dom';
import { AlertTriangle, Building2, ChevronRight, Printer } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { day, num } from '../../api/mappers';
import { useMyPayments, useMyPlots, type MyPlot } from '../../api/portal';
import { plotName } from '../../utils/plot';
import { useAuth } from '../../auth/useAuth';
import { Card } from '../../components/ui';
import { PaymentStatusBadge, PropertyStatusBadge } from '../../components/badges';
import { formatCurrency, formatDate } from '../../utils/helper';
import { monthName } from '../../utils/accounting';
import { PortalLayout } from './PortalLayout';
import { SlipDownload } from './SlipDownload';

/** Customer portal home: each plot at a glance, and every payment with its receipt. */
export const MyPlots = () => {
    const { user } = useAuth();
    const plots = useMyPlots();
    const payments = useMyPayments();
    const overdue = plots.data?.reduce((s, p) => s + (p.summary.overdueInstallments ?? 0), 0) ?? 0;
    const duesOwed = plots.data?.reduce((s, p) => s + Math.max(num(p.dues?.balance), 0), 0) ?? 0;

    return (
        <PortalLayout title="My Plots" icon={Building2}>
            <div className="space-y-8">
                <div>
                    <h2 className="text-2xl font-bold text-foreground">Assalam-o-Alaikum, {user?.name}</h2>
                    <p className="text-sm text-muted-foreground">Your plots, payments and dues with the society.</p>
                </div>

                {(overdue > 0 || duesOwed > 0) && (
                    <div className="flex gap-3 rounded-lg border border-danger/30 bg-danger/10 p-4 text-sm text-foreground">
                        <AlertTriangle size={20} className="shrink-0 text-danger" />
                        <div>
                            {overdue > 0 && <p>{overdue} installment{overdue === 1 ? ' is' : 's are'} overdue.</p>}
                            {duesOwed > 0 && <p>Monthly dues of {formatCurrency(duesOwed)} are unpaid.</p>}
                            <p className="text-muted-foreground">Please pay at the society office, or contact them if you've already paid.</p>
                        </div>
                    </div>
                )}

                <section className="grid gap-4 md:grid-cols-2">
                    {plots.error && <p className="text-sm text-danger">{errorMessage(plots.error)}</p>}
                    {plots.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
                    {plots.data?.length === 0 && <p className="text-sm text-muted-foreground">No plots are registered to you.</p>}
                    {plots.data?.map((plot) => <PlotCard key={plot.id} plot={plot} />)}
                </section>

                <Card className="p-6">
                    <h2 className="mb-4 text-lg font-semibold text-foreground">My Payments</h2>
                    {payments.error && <p className="text-sm text-danger">{errorMessage(payments.error)}</p>}
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-xs text-muted-foreground">
                                    <th className="px-3 py-2 text-left">Date</th>
                                    <th className="px-3 py-2 text-left">Plot</th>
                                    <th className="px-3 py-2 text-left">Description</th>
                                    <th className="px-3 py-2 text-left">Receipt</th>
                                    <th className="px-3 py-2 text-right">Amount</th>
                                    <th className="px-3 py-2 text-center">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {payments.data?.map((p) => (
                                    <tr key={p.id} className="border-b border-border/50">
                                        <td className="whitespace-nowrap px-3 py-2">{formatDate(day(p.date)!)}</td>
                                        <td className="px-3 py-2">{plotName(p.property)}</td>
                                        <td className="px-3 py-2">{p.description}</td>
                                        <td className="px-3 py-2 font-mono">
                                            <span className="inline-flex items-center gap-1.5">
                                                {p.receiptNo}
                                                {p.canViewReceipt && (
                                                    <Link
                                                        to={`/portal/payments/${p.id}/receipt`}
                                                        target="_blank"
                                                        className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                                        title="Print receipt"
                                                        aria-label={`Print receipt ${p.receiptNo}`}
                                                    >
                                                        <Printer size={14} />
                                                    </Link>
                                                )}
                                                {p.canViewReceipt && <SlipDownload payment={p} />}
                                            </span>
                                        </td>
                                        <td className="px-3 py-2 text-right font-medium">{formatCurrency(num(p.amount))}</td>
                                        <td className="px-3 py-2 text-center">
                                            <PaymentStatusBadge status={p.status} />
                                            {p.cancelled && <p className="mt-1 text-xs text-muted-foreground">Booking cancelled</p>}
                                        </td>
                                    </tr>
                                ))}
                                {payments.data?.length === 0 && (
                                    <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">No payments yet.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>
        </PortalLayout>
    );
};

const PlotCard = ({ plot }: { plot: MyPlot }) => {
    const total = num(plot.summary.totalAmount);
    const paid = num(plot.summary.totalPaid);
    const pct = total ? Math.min(Math.round((paid / total) * 100), 100) : 0;
    const dues = num(plot.dues?.balance);
    return (
        <Link to={`/portal/plots/${plot.id}`} className="group block">
            <Card className="h-full p-6 transition-colors group-hover:border-primary/50">
                <div className="mb-4 flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-foreground">{plotName(plot)} · {plot.size} Marla</h3>
                    <div className="flex items-center gap-2">
                        <PropertyStatusBadge status={plot.status} />
                        <ChevronRight size={18} className="text-muted-foreground group-hover:text-primary" />
                    </div>
                </div>
                {total > 0 && (
                    <div className="mb-4">
                        <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                            <span>Paid {formatCurrency(paid)} of {formatCurrency(total)}</span>
                            <span>{pct}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                            <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                )}
                <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div><dt className="text-muted-foreground">Remaining</dt><dd className="font-semibold text-foreground">{formatCurrency(num(plot.summary.pendingAmount))}</dd></div>
                    <div>
                        <dt className="text-muted-foreground">Next installment</dt>
                        <dd className="font-semibold text-foreground">
                            {plot.summary.nextDue ? `${formatCurrency(num(plot.summary.nextDue.amount))} on ${formatDate(day(plot.summary.nextDue.date)!)}` : '—'}
                        </dd>
                    </div>
                    {!!plot.summary.overdueInstallments && (
                        <div className="col-span-2 text-danger">{plot.summary.overdueInstallments} installment{plot.summary.overdueInstallments === 1 ? '' : 's'} overdue</div>
                    )}
                    {dues > 0 && (
                        <div className="col-span-2 text-danger">
                            Monthly dues owed: {formatCurrency(dues)}{plot.dues?.oldestUnpaid ? ` (since ${monthName(plot.dues.oldestUnpaid)})` : ''}
                        </div>
                    )}
                </dl>
            </Card>
        </Link>
    );
};

export default MyPlots;
