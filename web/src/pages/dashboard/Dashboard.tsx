import { useState, type ReactNode } from 'react';
import {
    AlarmClock, Building2, CalendarClock, ChevronRight, CircleCheck, CircleDollarSign, Clock, CopyCheck, FileWarning,
    HandCoins, House, Inbox, LayoutDashboard, Lock, Receipt, ShieldQuestion, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { StatCard } from '../../components/ui/StatCard';
import { BarChart, type Bar } from '../../components/charts/BarChart';
import { Donut } from '../../components/charts/Donut';
import { compactRupees } from '../../components/charts/format';
import { useOverview, useUnclearedCheques } from '../../api/queries';
import type { ApiOverview, OverviewHead } from '../../api/types';
import type { Permission } from '../../auth/AuthContext';
import { Card, Modal } from '../../components/ui';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatCurrency, formatDate, todayISO } from '../../utils/helper';
import { thisMonth } from '../../utils/accounting';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const rs = (v: string | number) => formatCurrency(Number(v));
const num = (n: number) => n.toLocaleString('en-PK');
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const monthName = (ym: string) => MONTHS[Number(ym.slice(5)) - 1]!;

/** First and last day of a "YYYY-MM" month. */
const monthRange = (ym: string) => thisMonth(new Date(Number(ym.slice(0, 4)), Number(ym.slice(5)) - 1, 1));

const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};

type LinkTo = (q: string) => string | undefined;

const Panel = ({ title, aside, children, className = '' }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) => (
    <Card className={`flex min-w-0 flex-col p-5 ${className}`}>
        <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
            <h2 className="font-semibold text-foreground">{title}</h2>
            {aside}
        </div>
        {children}
    </Card>
);

/* ------------------------------ needs attention ------------------------------ */

interface AttentionRow {
    key: string;
    icon: LucideIcon;
    tone: 'danger' | 'warning' | 'info';
    text: string;
    detail?: string;
    to?: string;
    onClick?: () => void;
}

const TONE = { danger: 'bg-danger/10 text-danger', warning: 'bg-warning/10 text-warning', info: 'bg-info/10 text-info' };

const Attention = ({ rows }: { rows: AttentionRow[] }) => {
    if (!rows.length) {
        return (
            <div className="flex flex-1 flex-col items-center justify-center gap-1.5 py-6 text-center">
                <CircleCheck size={28} className="text-success" />
                <p className="font-medium text-foreground">All clear</p>
                <p className="text-sm text-muted-foreground">Nothing is overdue or waiting on you.</p>
            </div>
        );
    }
    return (
        <ul className="-mx-2 divide-y divide-border/60">
            {rows.map((r) => {
                const body = (
                    <>
                        <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${TONE[r.tone]}`}><r.icon size={15} /></span>
                        <span className="min-w-0 flex-1 truncate text-sm text-foreground">{r.text}</span>
                        {r.detail && <span className="shrink-0 text-sm font-medium tabular-nums text-foreground">{r.detail}</span>}
                        {(r.to || r.onClick) && <ChevronRight size={16} className="shrink-0 text-muted-foreground group-hover:text-primary" />}
                    </>
                );
                const cls = 'group flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left';
                return (
                    <li key={r.key}>
                        {r.to ? <Link to={r.to} className={`${cls} hover:bg-muted/60`}>{body}</Link>
                            : r.onClick ? <button type="button" onClick={r.onClick} className={`${cls} hover:bg-muted/60`}>{body}</button>
                                : <div className={cls}>{body}</div>}
                    </li>
                );
            })}
        </ul>
    );
};

/** Only what needs doing: a row shows when its count is above zero. */
const attentionRows = (data: ApiOverview, can: (p: Permission) => boolean, report: LinkTo, openCheques: () => void): AttentionRow[] => {
    const m = data.money;
    const unclassified = data.books?.unclassified;
    const rows: (AttentionRow | false)[] = [
        data.overdueInstallments.count > 0 && {
            key: 'overdue', icon: AlarmClock, tone: 'danger',
            text: `${plural(data.overdueInstallments.count, 'installment')} overdue on ${plural(data.overdueInstallments.plots, 'plot')}`,
            detail: m ? rs(m.overdueInstallments) : undefined, to: report('report=installments'),
        },
        data.chequesWaiting.count > 0 && {
            key: 'cheques', icon: Clock, tone: 'warning',
            text: `${plural(data.chequesWaiting.count, 'cheque')} waiting to clear`,
            detail: m ? rs(m.chequesWaiting) : undefined, onClick: can('payments:read') ? openCheques : undefined,
        },
        data.unclearedPayments.count > 0 && {
            key: 'pending', icon: CalendarClock, tone: 'warning',
            text: `${plural(data.unclearedPayments.count, 'payment')} marked pending (e.g. post-dated)`,
            detail: m ? rs(m.unclearedPayments) : undefined, to: report('report=installments'),
        },
        !!unclassified && Number(unclassified.balance) !== 0 && {
            key: 'unclassified', icon: ShieldQuestion, tone: 'warning',
            text: 'Spending in Unclassified, waiting for its head',
            detail: rs(unclassified.balance), to: `/accounts/${unclassified.id}`,
        },
        data.newEnquiries > 0 && {
            key: 'enquiries', icon: Inbox, tone: 'info',
            text: `${plural(data.newEnquiries, 'new enquiry', 'new enquiries')} from the website`,
            to: can('enquiries:manage') ? '/website?tab=enquiries' : undefined,
        },
        data.missingDetails > 0 && {
            key: 'missing', icon: FileWarning, tone: 'info',
            text: `${plural(data.missingDetails, 'customer')} missing CNIC, phone or address`,
            to: can('customers:read') ? '/customers?filter=missing' : undefined,
        },
        data.duplicateGroups > 0 && {
            key: 'dupes', icon: CopyCheck, tone: 'info',
            text: `${plural(data.duplicateGroups, 'possible duplicate')} to review`,
            to: can('customers:read') ? '/customers/duplicates' : undefined,
        },
    ];
    return rows.filter((r): r is AttentionRow => !!r);
};

/** Cheques received but not yet cleared: opened from the "Needs attention" list. */
const ChequesModal = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
    const { data: cheques = [], isLoading } = useUnclearedCheques(open);
    return (
        <Modal isOpen={open} onClose={onClose} title={`Cheques waiting to clear (${cheques.length})`} maxWidth="2xl">
            <p className="mb-3 text-sm text-muted-foreground">
                Received and counted, but still in <em>Cheques in Hand</em>. Open the plot and use the ⋯ button on the payment once the bank clears it (or if it bounces).
            </p>
            {isLoading ? <p className="text-sm text-muted-foreground">Loading…</p> : (
                <div className="max-h-[60vh] overflow-auto">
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
                                    <td className="whitespace-nowrap py-2 text-right font-medium tabular-nums">{rs(c.amount)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Modal>
    );
};

/* --------------------------------- pieces --------------------------------- */

const QuickAction = ({ to, icon: Icon, label, primary }: { to: string; icon: LucideIcon; label: string; primary?: boolean }) => (
    <Link to={to} title={label} aria-label={label}
        className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${primary
            ? 'bg-primary text-primary-foreground hover:bg-primary-hover'
            : 'border border-border bg-card text-foreground hover:border-primary/50'}`}>
        <Icon size={16} />
        <span className="hidden sm:inline">{label}</span>
    </Link>
);

/** Four headline figures: money for those who may see it, otherwise counts. */
const Tiles = ({ data, report }: { data: ApiOverview; report: LinkTo }) => {
    const { money, books, properties: p } = data;
    const overdue = data.overdueInstallments;
    if (!money) {
        return (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <StatCard title="Available plots" value={num(p.available)} icon={House} tone="success"
                    to="/properties?status=available" description={`of ${plural(p.total, 'plot')}`} />
                <StatCard title="Reserved" value={num(p.reserved)} icon={Lock} tone="warning"
                    to="/properties?status=reserved" description="Booked, paying in installments" />
                <StatCard title="Customers" value={num(data.customers)} icon={Users} to="/customers" description="Currently own a plot" />
                <StatCard title="Overdue installments" value={num(overdue.count)} icon={AlarmClock}
                    tone={overdue.count ? 'danger' : 'primary'} to={report('report=installments')} description={`on ${plural(overdue.plots, 'plot')}`} />
            </div>
        );
    }
    const month = thisMonth();
    const today = todayISO();
    const prev = money.collections[money.collections.length - 2]!;
    const bank = books?.banks.reduce((s, b) => s + Number(b.balance), 0) ?? 0;
    const cash = Number(books?.cash?.balance ?? 0);
    return (
        // Full rupee amounts need the width of a phone; counts fit two to a row.
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Received this month" value={rs(money.receivedThisMonth.amount)} icon={CircleDollarSign} tone="success"
                to={report(`report=payments&from=${month.from}&to=${month.to}`)}
                description={`${plural(money.receivedThisMonth.count, 'payment')} · ${monthName(prev.month).slice(0, 3)} total Rs ${compactRupees(Number(prev.amount))}`} />
            <StatCard title="Still owed on sales" value={rs(money.owedOnSales.amount)} icon={Wallet}
                to={report('report=customers')} description={`on ${plural(money.owedOnSales.plots, 'booked plot')}`} />
            <StatCard title="Overdue installments" value={rs(money.overdueInstallments)} icon={AlarmClock}
                tone={overdue.count ? 'danger' : 'primary'} to={report('report=installments')}
                description={`${plural(overdue.count, 'installment')} on ${plural(overdue.plots, 'plot')}`} />
            {books ? (
                <StatCard title="Cash + bank" value={rs(cash + bank)} icon={Building2}
                    to="/accounts" description={`Cash Rs ${compactRupees(cash)} · Bank Rs ${compactRupees(bank)}`} />
            ) : (
                <StatCard title="Received today" value={rs(money.receivedToday.amount)} icon={HandCoins} tone="success"
                    to={report(`report=payments&from=${today}&to=${today}`)} description={plural(money.receivedToday.count, 'payment')} />
            )}
        </div>
    );
};

const collectionBars = (rows: NonNullable<ApiOverview['money']>['collections'], report: LinkTo): Bar[] =>
    rows.map((r, i) => {
        const last = i === rows.length - 1;
        const range = monthRange(r.month);
        return {
            key: r.month,
            label: monthName(r.month).slice(0, 3),
            value: Number(r.amount),
            highlight: last,
            tooltip: [`${monthName(r.month)} ${r.month.slice(0, 4)}${last ? ' (so far)' : ''}`, rs(r.amount), plural(r.count, 'payment')],
            href: report(`report=payments&from=${range.from}&to=${range.to}`),
        };
    });

/** The biggest expense and development heads, as thin bars on one scale. */
const Heads = ({ heads, seeAll }: { heads: OverviewHead[]; seeAll?: string }) => {
    if (!heads.length) return <p className="flex flex-1 items-center justify-center py-6 text-sm text-muted-foreground">Nothing spent in this period.</p>;
    const max = Math.max(...heads.map((h) => Number(h.amount)));
    return (
        <>
            <ul className="-mx-2 flex-1 space-y-0.5">
                {heads.map((h) => (
                    <li key={h.id}>
                        <Link to={`/accounts/${h.id}`} className="group block rounded-lg px-2 py-1.5 hover:bg-muted/60" title={`${h.code} ${h.name}: ${rs(h.amount)}`}>
                            <div className="flex items-baseline justify-between gap-3 text-sm">
                                <span className="truncate text-foreground group-hover:text-primary">{h.name}</span>
                                <span className="shrink-0 tabular-nums text-foreground">{compactRupees(Number(h.amount))}</span>
                            </div>
                            <div className="mt-1 h-1.5 rounded-full bg-muted">
                                <div className="h-1.5 rounded-full bg-primary" style={{ width: `${Math.max((Number(h.amount) / max) * 100, 2)}%` }} />
                            </div>
                        </Link>
                    </li>
                ))}
            </ul>
            {seeAll && <Link to={seeAll} className="mt-2 inline-flex items-center gap-1 self-start text-xs font-medium text-primary hover:underline">See all heads <ChevronRight size={14} /></Link>}
        </>
    );
};

/* --------------------------------- the page --------------------------------- */

export const Dashboard = () => {
    const { user, can } = useAuth();
    const { data, isLoading, error } = useOverview();
    const [chequesOpen, setChequesOpen] = useState(false);
    const [allTime, setAllTime] = useState(false);

    const canReports = can('reports:portfolio');
    const report: LinkTo = (q) => (canReports ? `/reports?${q}` : undefined);
    const today = todayISO();
    const month = thisMonth();
    const money = data?.money ?? null;
    const books = data?.books ?? null;
    const firstName = user?.name.split(' ')[0];

    const actions = [
        can('payments:write') && <QuickAction key="pay" to="/payments/bulk" icon={HandCoins} label="Record payments" primary />,
        can('expenses:write') && <QuickAction key="exp" to="/expenses/bulk" icon={Receipt} label="Record expenses" />,
        canReports && <QuickAction key="day" to={`/reports?report=payments&from=${today}&to=${today}`} icon={CalendarClock} label="Today's collections" />,
    ].filter(Boolean);

    const attention = data ? (
        <Attention rows={attentionRows(data, can, report, () => setChequesOpen(true))} />
    ) : null;

    return (
        <DashboardLayout title="Dashboard" icon={LayoutDashboard}>
            <div className="mx-auto flex max-w-[1400px] flex-col gap-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-foreground">{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
                        <p className="text-sm text-muted-foreground">{formatDate(today)} · every figure opens the page behind it</p>
                    </div>
                    {actions.length > 0 && <div className="flex flex-wrap gap-2">{actions}</div>}
                </div>

                {error && (
                    <div className="rounded-lg border border-danger/30 bg-danger/10 p-4 text-sm text-danger">
                        Couldn't load the overview: {errorMessage(error)}
                    </div>
                )}
                {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

                {data && (
                    <>
                        <Tiles data={data} report={report} />

                        <div className="grid gap-4 lg:grid-cols-3">
                            {money ? (
                                <Panel title="Collections" className="lg:col-span-2"
                                    aside={<span className="hidden text-xs text-muted-foreground sm:inline">received per month · this month so far</span>}>
                                    <BarChart label="Money received per month, last six months" bars={collectionBars(money.collections, report)} />
                                </Panel>
                            ) : (
                                <Panel title="Needs attention" className="lg:col-span-2">{attention}</Panel>
                            )}
                            <Panel title="Plots"
                                aside={can('properties:read') && <Link to="/properties" className="text-xs font-medium text-primary hover:underline">Open map</Link>}>
                                <div className="flex flex-1 items-center">
                                    <Donut
                                        centre={num(data.properties.total)}
                                        centreLabel="plots"
                                        slices={(['available', 'reserved', 'sold', 'pending'] as const)
                                            .filter((k) => k !== 'pending' || data.properties.pending > 0)
                                            .map((k) => ({
                                                key: k,
                                                label: k === 'pending' ? 'Pending payment' : k[0]!.toUpperCase() + k.slice(1),
                                                value: data.properties[k],
                                                color: `var(--plot-${k})`,
                                                href: can('properties:read') ? `/properties?status=${k}` : undefined,
                                            }))}
                                    />
                                </div>
                            </Panel>
                        </div>

                        {money && (
                            <div className="grid gap-4 lg:grid-cols-3">
                                <Panel title="Needs attention" className={books ? 'lg:col-span-2' : 'lg:col-span-3'}>{attention}</Panel>
                                {books && (
                                    <Panel title="Where the money went"
                                        aside={
                                            <div className="flex rounded-lg bg-muted p-0.5 text-xs" role="group" aria-label="Period">
                                                {[false, true].map((all) => (
                                                    <button key={String(all)} type="button" onClick={() => setAllTime(all)} aria-pressed={allTime === all}
                                                        className={`whitespace-nowrap rounded-md px-2 py-1 font-medium ${allTime === all ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                                                        {all ? 'All time' : 'Month'}
                                                    </button>
                                                ))}
                                            </div>
                                        }>
                                        <Heads heads={allTime ? books.topHeads : books.topHeadsThisMonth}
                                            seeAll={can('reports:income-statement') ? (allTime ? '/statements?tab=pl' : `/statements?tab=pl&from=${month.from}&to=${month.to}`) : undefined} />
                                    </Panel>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
            <ChequesModal open={chequesOpen} onClose={() => setChequesOpen(false)} />
        </DashboardLayout>
    );
};
