import { useQuery } from '@tanstack/react-query';
import { Building2, KeyRound, Printer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../../api/client';
import { day, num } from '../../api/mappers';
import type { ApiPayment, ApiSummary, PlotRef } from '../../api/types';
import { useAuth } from '../../auth/useAuth';
import { Card } from '../../components/ui';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { PaymentStatusBadge, PropertyStatusBadge } from '../../components/badges';
import type { PropertyStatus } from '../../constants/property';
import { formatCurrency, formatDate } from '../../utils/helper';

interface MyPlot extends PlotRef {
    size: string;
    status: PropertyStatus;
    registeredAt: string;
    summary: Omit<ApiSummary, 'schedule'>;
}

type MyPayment = Pick<ApiPayment, 'id' | 'date' | 'description' | 'receiptNo' | 'amount' | 'status'> & {
    property: PlotRef;
    canViewReceipt: boolean;
    cancelled: boolean;
};

const plotName = (p: PlotRef) => `Plot ${p.block ? `${p.block}-` : ''}${p.number}`;

/**
 * Customer portal (first version): own plots with balances, and own payments.
 * Full schedule and printable slips come in Phase 5.
 */
export const MyPlots = () => {
    const { user } = useAuth();
    const plots = useQuery({ queryKey: ['me', 'properties'], queryFn: () => api.get<MyPlot[]>('/me/properties') });
    const payments = useQuery({ queryKey: ['me', 'payments'], queryFn: () => api.get<MyPayment[]>('/me/payments') });

    return (
        <DashboardLayout
            hideSidebar
            title="My Plots"
            icon={Building2}
            actions={
                <Link to="/change-password" className="rounded-lg p-2 hover:bg-muted" title="Change password" aria-label="Change password">
                    <KeyRound size={18} className="text-muted-foreground" />
                </Link>
            }
        >
            <div className="container mx-auto space-y-8">
                <h1 className="text-2xl font-bold text-foreground">Assalam-o-Alaikum, {user?.name}</h1>

                <section className="grid gap-4 md:grid-cols-2">
                    {plots.error && <p className="text-sm text-danger">{errorMessage(plots.error)}</p>}
                    {plots.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
                    {plots.data?.length === 0 && <p className="text-sm text-muted-foreground">No plots are registered to you.</p>}
                    {plots.data?.map((plot) => (
                        <Card key={plot.id} className="p-6">
                            <div className="mb-4 flex items-center justify-between">
                                <h2 className="text-lg font-semibold text-foreground">{plotName(plot)} · {plot.size} Marla</h2>
                                <PropertyStatusBadge status={plot.status} />
                            </div>
                            <dl className="grid grid-cols-2 gap-3 text-sm">
                                <div><dt className="text-muted-foreground">Total price</dt><dd className="font-semibold">{formatCurrency(num(plot.summary.totalAmount))}</dd></div>
                                <div><dt className="text-muted-foreground">Paid</dt><dd className="font-semibold text-success">{formatCurrency(num(plot.summary.totalPaid))}</dd></div>
                                <div><dt className="text-muted-foreground">Remaining</dt><dd className="font-semibold text-danger">{formatCurrency(num(plot.summary.pendingAmount))}</dd></div>
                                <div>
                                    <dt className="text-muted-foreground">Next installment</dt>
                                    <dd className="font-semibold">
                                        {plot.summary.nextDue ? `${formatCurrency(num(plot.summary.nextDue.amount))} on ${formatDate(plot.summary.nextDue.date)}` : '—'}
                                    </dd>
                                </div>
                            </dl>
                            {!!plot.summary.overdueInstallments && (
                                <p className="mt-4 text-sm text-danger">{plot.summary.overdueInstallments} installment(s) overdue.</p>
                            )}
                        </Card>
                    ))}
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
                                        <td className="px-3 py-2 whitespace-nowrap">{formatDate(day(p.date)!)}</td>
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
        </DashboardLayout>
    );
};

export default MyPlots;
