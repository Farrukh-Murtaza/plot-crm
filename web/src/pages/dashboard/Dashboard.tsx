import { Building2, CircleDollarSign, Clock, House, LayoutDashboard, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StatCard } from '../../components/ui/StatCard';
import { useOverview } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatCurrency } from '../../utils/helper';

export const Dashboard = () => {
    const { user, can } = useAuth();
    const canSeeNumbers = can('reports:read');
    const { data, isLoading, error } = useOverview(canSeeNumbers);
    const value = (n: number | undefined) => (isLoading || n === undefined ? '…' : n.toLocaleString('en-PK'));

    return (
        <DashboardLayout title="Dashboard" icon={LayoutDashboard}>
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-foreground">Dashboard</h1>
                <p className="mt-1 text-sm text-muted-foreground">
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
        </DashboardLayout>
    );
};
