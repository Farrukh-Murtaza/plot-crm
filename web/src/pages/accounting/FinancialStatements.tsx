import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { CheckCircle, Landmark, Printer, XCircle } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, TextField } from '../../components/ui';
import {
    useBalanceSheet,
    useIncomeStatement,
    useTrialBalance,
    type StatementSection,
} from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { useSettings } from '../../data/settings';
import { useAuth } from '../../auth/useAuth';
import type { Permission } from '../../auth/AuthContext';
import { formatDate } from '../../utils/helper';
import { formatAmount, thisFiscalYear, thisMonth } from '../../utils/accounting';

type Tab = 'trial' | 'pl' | 'bs';
const ALL_TABS: { id: Tab; label: string; permission: Permission }[] = [
    { id: 'pl', label: 'Profit & Loss', permission: 'reports:income-statement' },
    { id: 'bs', label: 'Balance Sheet', permission: 'reports:balance-sheet' },
    { id: 'trial', label: 'Trial Balance', permission: 'reports:trial-balance' },
];

const asOfText = (d?: string) => (d ? `as of ${formatDate(d)}` : 'to date');

export const FinancialStatements = () => {
    // ?tab=pl&from=…&to=… opens a statement for a period (linked from the dashboard).
    const [search] = useSearchParams();
    const { can } = useAuth();
    // Only the statements this role may see.
    const TABS = ALL_TABS.filter((t) => can(t.permission));
    const [picked, setTab] = useState<Tab>(() => (search.get('tab') as Tab) ?? 'pl');
    const tab = TABS.find((t) => t.id === picked)?.id ?? TABS[0]?.id ?? 'pl';
    const [range, setRange] = useState<{ from?: string; to?: string }>(() => {
        if (search.get('from') || search.get('to')) return { from: search.get('from') ?? undefined, to: search.get('to') ?? undefined };
        const fy = thisFiscalYear();
        return { from: fy.from, to: fy.to };
    });
    const [asOf, setAsOf] = useState<string | undefined>(undefined);
    const settings = useSettings();

    return (
        <DashboardLayout
            title="Financial Statements"
            icon={Landmark}
            actions={
                <button type="button" onClick={() => window.print()} className="rounded-lg p-2 hover:bg-muted" aria-label="Print statement" title="Print">
                    <Printer size={18} className="text-muted-foreground" />
                </button>
            }
        >
            <div role="tablist" className="mb-6 flex gap-1 border-b border-border print:hidden">
                {TABS.map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                        className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ${tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div className="mb-4 flex flex-col gap-3 print:hidden md:flex-row md:items-end">
                {tab === 'pl' ? (
                    <>
                        <TextField label="From" type="date" value={range.from ?? ''} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value || undefined }))} />
                        <TextField label="To" type="date" value={range.to ?? ''} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value || undefined }))} />
                        <div className="flex flex-wrap gap-2">
                            <Button variant="secondary" onClick={() => setRange(thisMonth())}>This month</Button>
                            <Button variant="secondary" onClick={() => { const fy = thisFiscalYear(); setRange({ from: fy.from, to: fy.to }); }}>This fiscal year</Button>
                            <Button variant="secondary" onClick={() => setRange({})}>All time</Button>
                        </div>
                    </>
                ) : (
                    <>
                        <TextField label="As of" type="date" value={asOf ?? ''} onChange={(e) => setAsOf(e.target.value || undefined)} />
                        <Button variant="secondary" onClick={() => setAsOf(undefined)}>Everything to date</Button>
                    </>
                )}
            </div>

            <Card className="p-6 print:border-0 print:p-0 print:shadow-none">
                <p className="hidden text-lg font-bold print:block">{settings.companyName}</p>
                {tab === 'pl' && <ProfitAndLoss range={range} />}
                {tab === 'bs' && <BalanceSheetView asOf={asOf} />}
                {tab === 'trial' && <TrialBalanceView asOf={asOf} />}
            </Card>
        </DashboardLayout>
    );
};

/* -------------------------------------------------------------------------- */

const SectionRows = ({ section, empty }: { section: StatementSection; empty: string }) => (
    <>
        {section.rows.length === 0 && (
            <tr><td colSpan={2} className="py-2 pl-4 text-muted-foreground">{empty}</td></tr>
        )}
        {section.rows.map((r) => (
            <tr key={r.id} className={r.isGroup ? 'font-medium' : ''}>
                <td className="py-1.5" style={{ paddingLeft: 16 + r.depth * 20 }}>
                    {r.isGroup ? r.name : (
                        <Link to={`/accounts/${r.id}`} className="hover:text-primary hover:underline">{r.name}</Link>
                    )}
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{r.code}</span>
                </td>
                <td className={`py-1.5 text-right tabular-nums ${r.isGroup ? '' : 'text-muted-foreground'}`}>{formatAmount(r.amount)}</td>
            </tr>
        ))}
    </>
);

const SectionHead = ({ children }: { children: React.ReactNode }) => (
    <tr><th colSpan={2} className="pt-5 pb-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">{children}</th></tr>
);

const TotalRow = ({ label, amount, strong }: { label: string; amount: string | number; strong?: boolean }) => (
    <tr className={`border-t border-border ${strong ? 'text-base font-bold' : 'font-semibold'}`}>
        <td className="py-2">{label}</td>
        <td className={`py-2 text-right tabular-nums ${Number(amount) < 0 ? 'text-danger' : ''}`}>{formatAmount(amount)}</td>
    </tr>
);

const Loading = ({ error }: { error: unknown }) =>
    error ? <p className="text-danger">{errorMessage(error)}</p> : <p className="text-muted-foreground">Loading…</p>;

const ProfitAndLoss = ({ range }: { range: { from?: string; to?: string } }) => {
    const { data, error } = useIncomeStatement(range);
    if (!data) return <Loading error={error} />;
    const period = range.from || range.to
        ? `${range.from ? formatDate(range.from) : 'the start'} to ${range.to ? formatDate(range.to) : 'today'}`
        : 'all time';
    const profit = Number(data.netProfit);
    return (
        <>
            <h2 className="text-xl font-bold text-foreground">Profit &amp; Loss</h2>
            <p className="mb-2 text-sm text-muted-foreground">For {period}</p>
            <table className="w-full text-sm">
                <tbody>
                    <SectionHead>Revenue</SectionHead>
                    <SectionRows section={data.revenue} empty="No revenue in this period." />
                    <TotalRow label="Total revenue" amount={data.revenue.total} />
                    <SectionHead>Expenses</SectionHead>
                    <SectionRows section={data.expenses} empty="No expenses in this period." />
                    <TotalRow label="Total expenses" amount={data.expenses.total} />
                    <tr><td colSpan={2} className="py-2" /></tr>
                    <TotalRow label={profit >= 0 ? 'Net profit' : 'Net loss'} amount={data.netProfit} strong />
                </tbody>
            </table>
            <p className="mt-4 text-xs text-muted-foreground">
                Plot money received is held in Customer Advances (a liability), not counted as revenue, until it's recognised. See the balance sheet.
            </p>
        </>
    );
};

const BalanceSheetView = ({ asOf }: { asOf?: string }) => {
    const { data, error } = useBalanceSheet(asOf);
    if (!data) return <Loading error={error} />;
    return (
        <>
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-foreground">Balance Sheet</h2>
                    <p className="mb-2 text-sm text-muted-foreground">{asOfText(asOf)}</p>
                </div>
                <Balanced ok={data.isBalanced} />
            </div>
            <table className="w-full text-sm">
                <tbody>
                    <SectionHead>Assets</SectionHead>
                    <SectionRows section={data.assets} empty="No assets." />
                    <TotalRow label="Total assets" amount={data.assets.total} strong />
                    <SectionHead>Liabilities</SectionHead>
                    <SectionRows section={data.liabilities} empty="No liabilities." />
                    <TotalRow label="Total liabilities" amount={data.liabilities.total} />
                    <SectionHead>Equity</SectionHead>
                    <SectionRows section={data.equity} empty="" />
                    <tr>
                        <td className="py-1.5 pl-4">Profit to date</td>
                        <td className="py-1.5 text-right tabular-nums text-muted-foreground">{formatAmount(data.equity.profitToDate)}</td>
                    </tr>
                    <TotalRow label="Total equity" amount={data.equity.total} />
                    <tr><td colSpan={2} className="py-2" /></tr>
                    <TotalRow label="Total liabilities and equity" amount={data.totalLiabilitiesAndEquity} strong />
                </tbody>
            </table>
        </>
    );
};

const TrialBalanceView = ({ asOf }: { asOf?: string }) => {
    const { data, error } = useTrialBalance(asOf);
    if (!data) return <Loading error={error} />;
    return (
        <>
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-foreground">Trial Balance</h2>
                    <p className="mb-4 text-sm text-muted-foreground">{asOfText(asOf)}</p>
                </div>
                <Balanced ok={data.isBalanced} />
            </div>
            <table className="w-full text-sm">
                <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="py-2 text-left">Code</th>
                        <th className="py-2 text-left">Account</th>
                        <th className="py-2 text-right">Debit</th>
                        <th className="py-2 text-right">Credit</th>
                    </tr>
                </thead>
                <tbody>
                    {data.rows.map((r) => (
                        <tr key={r.id} className="border-b border-border/50">
                            <td className="py-1.5 font-mono text-muted-foreground">{r.code}</td>
                            <td className="py-1.5"><Link to={`/accounts/${r.id}`} className="hover:text-primary hover:underline">{r.name}</Link></td>
                            <td className="py-1.5 text-right tabular-nums">{Number(r.debit) ? formatAmount(r.debit) : ''}</td>
                            <td className="py-1.5 text-right tabular-nums">{Number(r.credit) ? formatAmount(r.credit) : ''}</td>
                        </tr>
                    ))}
                    {data.rows.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">Nothing posted yet.</td></tr>}
                    <tr className="font-bold">
                        <td className="py-2" colSpan={2}>Total</td>
                        <td className="py-2 text-right tabular-nums">{formatAmount(data.totalDebit)}</td>
                        <td className="py-2 text-right tabular-nums">{formatAmount(data.totalCredit)}</td>
                    </tr>
                </tbody>
            </table>
        </>
    );
};

const Balanced = ({ ok }: { ok: boolean }) =>
    ok ? (
        <span className="flex items-center gap-1 text-sm text-success"><CheckCircle size={16} /> Balanced</span>
    ) : (
        <span className="flex items-center gap-1 text-sm text-danger"><XCircle size={16} /> Not balanced</span>
    );

export default FinancialStatements;
