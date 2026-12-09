import {
    AlarmClock, Banknote, Building2, CircleDollarSign, Clock, CopyCheck, FileWarning, HandCoins, HardHat, House, Inbox,
    Landmark, LayoutDashboard, ListChecks, Lock, ShieldQuestion, Users, Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StatCard } from '../../components/ui/StatCard';
import { useOverview, useUnclearedCheques } from '../../api/queries';
import { Card } from '../../components/ui';
import { formatDate, todayISO } from '../../utils/helper';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatCurrency } from '../../utils/helper';
import { thisMonth } from '../../utils/accounting';

/** A small heading over each row of cards. */
const Section = ({ title, counts, children }: { title: string; counts?: boolean; children: React.ReactNode }) => (
    <section className="mb-6">
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h2>
        {/* Short counts fit two to a row on a phone; money needs the full width. */}
        <div className={`grid gap-4 ${counts ? 'grid-cols-2' : 'sm:grid-cols-2'} xl:grid-cols-4`}>{children}</div>
    </section>
);

export const Dashboard = () => {
    const { user, can } = useAuth();
    const canSeeNumbers = can('dashboard:money');
    const canBooks = can('accounts:read');
    const { data, isLoading, error } = useOverview(canSeeNumbers);
    const { data: cheques = [] } = useUnclearedCheques(can('payments:read'));
    const count = (n: number | undefined) => (isLoading || n === undefined ? '…' : n.toLocaleString('en-PK'));
    const money = (v: string | number | undefined) => (v === undefined ? '…' : formatCurrency(Number(v)));
    const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

    const today = todayISO();
    const month = thisMonth();
    const p = data?.properties;
    const bankTotal = data?.banks.reduce((s, b) => s + Number(b.balance), 0);
    const spent = data ? Number(data.spentThisMonth.expenses) + Number(data.spentThisMonth.development) : undefined;
    const topTotal = data?.topHeads.reduce((s, h) => s + Number(h.amount), 0) ?? 0;

    return (
        <DashboardLayout title="Dashboard" icon={LayoutDashboard}>
            <p className="mb-6 text-sm text-muted-foreground">
                Welcome back{user ? `, ${user.name}` : ''}. Every figure opens the page behind it.
            </p>

            {error && (
                <div className="mb-6 rounded-lg border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
                    Couldn't load the overview: {errorMessage(error)}
                </div>
            )}

            {!canSeeNumbers && <p className="text-sm text-muted-foreground">Use the menu to get started.</p>}

            {canSeeNumbers && (
                <>
                    <Section title="Plots" counts>
                        <StatCard title="Available" value={count(p?.available)} icon={House} tone="success" to="/properties?status=available"
                            description={p ? `of ${p.total} plots · ready to sell` : 'Ready to sell'} />
                        <StatCard title="Reserved" value={count(p?.reserved)} icon={Lock} tone="warning" to="/properties?status=reserved"
                            description="Booked, being paid in installments" />
                        <StatCard title="Sold" value={count(p?.sold)} icon={Building2} to="/properties?status=sold" description="Fully sold" />
                        <StatCard title="All Plots" value={count(p?.total)} icon={Building2} to="/properties"
                            description={p?.pending ? `${p.pending} pending` : 'The master plan'} />
                    </Section>

                    <Section title="Money in">
                        <StatCard title="Received Today" value={money(data?.receivedToday.amount)} icon={HandCoins} tone="success"
                            to={`/reports?report=payments&from=${today}&to=${today}`}
                            description={data ? plural(data.receivedToday.count, 'payment') : ''} />
                        <StatCard title="Received This Month" value={money(data?.receivedThisMonth.amount)} icon={CircleDollarSign} tone="success"
                            to={`/reports?report=payments&from=${month.from}&to=${month.to}`}
                            description={data ? plural(data.receivedThisMonth.count, 'payment') : ''} />
                        <StatCard title="Still Owed on Sales" value={money(data?.owedOnSales.amount)} icon={Wallet}
                            to="/reports?report=customers"
                            description={data ? `on ${plural(data.owedOnSales.plots, 'booked plot')}` : ''} />
                        <StatCard title="Overdue Installments" value={money(data?.overdueInstallments.amount)} icon={AlarmClock}
                            tone={data && data.overdueInstallments.count ? 'danger' : 'primary'}
                            to="/reports?report=installments"
                            description={data ? `${plural(data.overdueInstallments.count, 'installment')} on ${plural(data.overdueInstallments.plots, 'plot')}` : ''} />
                    </Section>

                    {canBooks && (
                        <Section title="Cash & books">
                            <StatCard title="Cash in Hand" value={money(data?.cash?.balance ?? 0)} icon={Banknote}
                                to={data?.cash ? `/accounts/${data.cash.id}` : '/accounts'} description="1110 Cash in Hand ledger" />
                            <StatCard title="Bank" value={money(bankTotal)} icon={Landmark}
                                to={data?.banks.length === 1 ? `/accounts/${data.banks[0]!.id}` : '/accounts'}
                                description={data?.chequesInHand && Number(data.chequesInHand.balance)
                                    ? `+ ${money(data.chequesInHand.balance)} in cheques not yet cleared`
                                    : data?.banks.length === 1 ? `${data.banks[0]!.code} ${data.banks[0]!.name}` : `${data?.banks.length ?? 0} accounts`} />
                            <StatCard title="Spent This Month" value={money(spent)} icon={HardHat}
                                to={`/statements?tab=pl&from=${month.from}&to=${month.to}`}
                                description={data ? `${money(data.spentThisMonth.expenses)} running costs · ${money(data.spentThisMonth.development)} works` : ''} />
                            <StatCard title="Unclassified" value={money(data?.unclassified?.balance ?? 0)} icon={ShieldQuestion}
                                tone={data?.unclassified && Number(data.unclassified.balance) ? 'warning' : 'primary'}
                                to={data?.unclassified ? `/accounts/${data.unclassified.id}` : '/accounts'}
                                description="Waiting for the right head: tick and move" />
                        </Section>
                    )}

                    <Section title="People" counts>
                        <StatCard title="Customers" value={count(data?.customers)} icon={Users} to="/customers" description="Currently own a plot" />
                        <StatCard title="Missing Details" value={count(data?.missingDetails)} icon={FileWarning}
                            tone={data?.missingDetails ? 'warning' : 'primary'} to="/customers?filter=missing"
                            description="CNIC, phone or address not recorded" />
                        <StatCard title="Possible Duplicates" value={count(data?.duplicateGroups)} icon={CopyCheck}
                            tone={data?.duplicateGroups ? 'warning' : 'primary'} to="/customers/duplicates"
                            description="Same phone or name: review and merge" />
                        <StatCard title="New Enquiries" value={count(data?.newEnquiries)} icon={Inbox}
                            tone={data?.newEnquiries ? 'danger' : 'primary'} to="/website?tab=enquiries"
                            description="From the website, not yet handled" />
                    </Section>

                    {canBooks && data && data.topHeads.length > 0 && (
                        <Card className="mb-6 p-5">
                            <div className="mb-3 flex items-center gap-2">
                                <ListChecks size={18} className="text-primary" />
                                <h2 className="font-semibold text-foreground">Where the money went</h2>
                                <span className="text-xs text-muted-foreground">biggest heads, all time · open a head to tally it</span>
                            </div>
                            <ul className="space-y-2">
                                {data.topHeads.map((h) => {
                                    const share = topTotal ? (Number(h.amount) / topTotal) * 100 : 0;
                                    return (
                                        <li key={h.id}>
                                            <Link to={`/accounts/${h.id}`} className="group block rounded-lg px-2 py-1 hover:bg-muted/50">
                                                <div className="flex items-baseline justify-between gap-4 text-sm">
                                                    <span className="truncate group-hover:text-primary">
                                                        <span className="font-mono text-xs text-muted-foreground">{h.code}</span> {h.name}
                                                    </span>
                                                    <span className="shrink-0 tabular-nums">{formatCurrency(Number(h.amount))}</span>
                                                </div>
                                                <div className="mt-1 h-1.5 rounded-full bg-muted">
                                                    <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(share, 1)}%` }} />
                                                </div>
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </Card>
                    )}
                </>
            )}

            {data && data.unclearedPayments.count > 0 && (
                <div className="mb-6 flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 p-4 text-sm text-foreground">
                    <Clock size={18} className="text-warning" />
                    <span>
                        {data.unclearedPayments.count} payment{data.unclearedPayments.count === 1 ? ' is' : 's are'} still pending
                        ({formatCurrency(Number(data.unclearedPayments.amount))}), e.g. post-dated cheques.
                        Open the plot and use <em>Mark received</em> once the money is in.
                    </span>
                    <Link to="/reports?report=installments" className="ml-auto whitespace-nowrap font-medium text-primary">View</Link>
                </div>
            )}

            {cheques.length > 0 && (
                <Card className="p-5">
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
