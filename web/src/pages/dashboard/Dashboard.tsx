import { Building2, CircleDollarSign, Clock, House, LayoutDashboard, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StatCard } from '../../components/ui/StatCard';
import { useOverview, useUnclearedCheques } from '../../api/queries';
import { Card } from '../../components/ui';
import { formatDate } from '../../utils/helper';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatCurrency } from '../../utils/helper';

export const Dashboard = () => {
    const { user, can } = useAuth();
    const canSeeNumbers = can('reports:read');
    const { data, isLoading, error } = useOverview(canSeeNumbers);
    const { data: cheques = [] } = useUnclearedCheques(can('payments:read'));
    const value = (n: number | undefined) => (isLoading || n === undefined ? '…' : n.toLocaleString('en-PK'));

    return (
        <DashboardLayout title="Dashboard" icon={LayoutDashboard}>
            <div className="mb-6">
                <p className="text-sm text-muted-foreground">
                    Welcome back{user ? `, ${user.name}` : ''}. Here's an overview of the society.
                </p>
            </div>

            {error && (
                <div className="mb-6 rounded-lg border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
                    Couldn't load the overview: {errorMessage(error)}
                </div>
            )}

            {canSeeNumbers ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                    <StatCard
                        title="Total Plots"
                        value={value(data?.properties.total)}
                        icon={Building2}
                        description={data ? `${data.properties.reserved} reserved · ${data.properties.sold} sold` : 'All registered plots'}
                    />
                    <StatCard
                        title="Available Plots"
                        value={value(data?.properties.available)}
                        icon={House}
                        description="Ready to sell"
                    />
                    <StatCard
                        title="Customers"
                        value={value(data?.customers)}
                        icon={Users}
                        description="Currently own a plot"
                    />
                    <StatCard
                        title="Received This Month"
                        value={data ? formatCurrency(Number(data.receivedThisMonth.amount)) : '…'}
                        icon={CircleDollarSign}
                        description={data ? `${data.receivedThisMonth.count} payment${data.receivedThisMonth.count === 1 ? '' : 's'}` : ''}
                    />
                </div>
            ) : (
                <p className="text-sm text-muted-foreground">Use the menu to get started.</p>
            )}

            {data && data.unclearedPayments.count > 0 && (
                <div className="mt-6 flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
                    <Clock size={18} className="text-warning" />
                    <span>
                        {data.unclearedPayments.count} payment{data.unclearedPayments.count === 1 ? ' is' : 's are'} still pending
                        ({formatCurrency(Number(data.unclearedPayments.amount))}), e.g. cheques not yet cleared.
                        Open the plot and use <em>Mark received</em> once the money is in.
                    </span>
                    <Link to="/properties" className="ml-auto whitespace-nowrap font-medium text-primary">View plots</Link>
                </div>
            )}

            {cheques.length > 0 && (
                <Card className="mt-6 p-5">
                    <h2 className="mb-1 font-semibold text-foreground">Cheques waiting to clear ({cheques.length})</h2>
                    <p className="mb-3 text-sm text-muted-foreground">
                        Received and counted, but still in <em>Cheques in Hand</em>. Open the plot and use the ⋯ button on the payment once the bank clears it (or if it bounces).
                    </p>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <tbody>
                                {cheques.map((c) => (
                                    <tr key={c.id} className="border-b border-border/50">
                                        <td className="whitespace-nowrap py-2 pr-3">{formatDate(c.date.slice(0, 10))}</td>
                                        <td className="py-2 pr-3">
                                            <Link to={`/properties/${c.property.id}?tab=payments`} className="text-primary hover:underline">
                                                Plot {c.property.block ? `${c.property.block}-` : ''}{c.property.number}
                                            </Link>
                                            {c.person && <span className="text-muted-foreground"> · {c.person.name}</span>}
                                        </td>
                                        <td className="whitespace-nowrap py-2 pr-3 font-mono text-xs">{c.receiptNo}</td>
                                        <td className="whitespace-nowrap py-2 text-right font-medium tabular-nums">{formatCurrency(Number(c.amount))}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}
        </DashboardLayout>
    );
};
