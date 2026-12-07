import { PrintLogo } from '../../components/brand/Brand';
import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useStatement } from '../../api/portal';
import { errorMessage } from '../../api/client';
import { day, num } from '../../api/mappers';
import { useSettings } from '../../data/settings';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { Button } from '../../components/ui';
import { PAYMENT_METHODS, PAYMENT_TYPES } from '../../constants/payment';
import { formatCurrency, formatDate, formatDateTime } from '../../utils/helper';
import { monthName } from '../../utils/accounting';

const typeLabel = (t: string) => (t === 'transfer_fee' ? 'Transfer Fee' : PAYMENT_TYPES.find((x) => x.value === t)?.label ?? t);
const methodLabel = (m: string) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m;
const PLAN_LABEL: Record<string, string> = { monthly: 'monthly', quarterly: 'every 3 months', semiannual: 'every 6 months', yearly: 'yearly' };
const SCHEDULE_LABEL: Record<string, string> = { paid: 'Paid', partial: 'Part paid', due: 'Due', overdue: 'Overdue', upcoming: 'Upcoming' };
const d = (iso: string | null | undefined) => (iso ? formatDate(day(iso)!) : '—');

const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
    <th className={`border-b border-neutral-400 px-2 py-1.5 first:pl-0 last:pr-0 ${right ? 'text-right' : 'text-left'}`}>{children}</th>
);

/** Printable account statement of one plot, for staff or (asCustomer) the owner. */
export const StatementPage = ({ asCustomer = false }: { asCustomer?: boolean }) => {
    const { id } = useParams<{ id: string }>();
    const { data: s, isLoading, error } = useStatement(id, asCustomer);
    const settings = useSettings();

    useEffect(() => {
        if (s) document.title = `Statement - Plot ${s.property.block ? `${s.property.block}-` : ''}${s.property.number}`;
    }, [s]);

    if (isLoading) return <FullPageSpinner />;
    if (!s) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-background p-6 text-center text-foreground">
                <p>Couldn't load this statement: {errorMessage(error)}</p>
            </main>
        );
    }

    const company = s.company?.name ? s.company : {
        name: settings.companyName, phone: settings.companyPhone, email: settings.companyEmail, address: settings.companyAddress,
    };
    const p = s.property;
    const plot = `${p.block ? `Block ${p.block}, ` : ''}Plot ${p.number}${p.street ? `, Street ${p.street}` : ''}`;
    const features = [p.isCorner && 'Corner', p.isParkFace && 'Park facing'].filter(Boolean).join(', ');
    const schedule = s.summary.schedule ?? [];
    const duesBalance = num(s.dues?.balance);

    return (
        <div className="min-h-screen bg-muted/40 py-8 print:bg-white print:py-0">
            <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between px-4 print:hidden">
                <Button variant="secondary" onClick={() => (window.history.length > 1 ? window.history.back() : window.close())}>
                    <ArrowLeft size={16} className="mr-2" /> Back
                </Button>
                <Button onClick={() => window.print()}>
                    <Printer size={16} className="mr-2" /> Print
                </Button>
            </div>

            <article className="mx-auto max-w-3xl space-y-6 bg-white p-8 text-sm text-neutral-900 shadow-sm print:max-w-none print:p-0 print:shadow-none">
                <header className="flex items-start justify-between border-b-2 border-neutral-900 pb-4">
                    <div>
                        <PrintLogo />
                        <h1 className="text-2xl font-bold">{company.name}</h1>
                        {company.address && <p className="text-neutral-600">{company.address}</p>}
                        <p className="text-neutral-600">{[company.phone, company.email].filter(Boolean).join(' · ')}</p>
                    </div>
                    <div className="text-right">
                        <p className="text-lg font-bold uppercase tracking-wide">Account Statement</p>
                        <p className="text-neutral-600">As of {formatDate(s.generatedAt)}</p>
                    </div>
                </header>

                <section className="grid grid-cols-2 gap-6">
                    <div>
                        <h2 className="mb-1 font-semibold uppercase text-neutral-500">Plot</h2>
                        <p className="font-medium">{plot}</p>
                        <p>{p.size} Marla{features ? ` · ${features}` : ''}{p.project ? ` · ${p.project}` : ''}</p>
                    </div>
                    <div>
                        <h2 className="mb-1 font-semibold uppercase text-neutral-500">Owner</h2>
                        {s.owner ? (
                            <>
                                <p className="font-medium">{s.owner.title} {s.owner.name}</p>
                                <p>{s.owner.fatherHusband === 'husband' ? 'W/O' : 'S/O / D/O'} {s.owner.fatherHusbandName} · CNIC {s.owner.cnic}</p>
                                <p>{s.owner.phone}</p>
                                <p className="text-neutral-600">Owner since {d(s.owner.registeredAt)}</p>
                            </>
                        ) : (
                            <p>No current owner</p>
                        )}
                    </div>
                </section>

                {s.terms && (
                    <section className="rounded border border-neutral-300 p-4">
                        <div className="grid grid-cols-4 gap-4 text-center">
                            <Fig label="Total price" value={formatCurrency(num(s.terms.totalAmount))} />
                            <Fig label="Paid" value={formatCurrency(num(s.summary.totalPaid))} />
                            <Fig label="Balance" value={formatCurrency(num(s.summary.pendingAmount))} strong />
                            <Fig label="Overdue installments" value={String(s.summary.overdueInstallments ?? 0)} />
                        </div>
                        <p className="mt-3 text-center text-neutral-600">
                            Booked {d(s.terms.bookingDate)} · rate {formatCurrency(num(s.terms.ratePerMarla))} per marla · down payment {formatCurrency(num(s.terms.downPayment))}
                            {s.terms.plan && ` · ${s.terms.plan.totalInstallments} installments of ${formatCurrency(num(s.terms.plan.installmentAmount))}, ${PLAN_LABEL[s.terms.plan.installmentType] ?? s.terms.plan.installmentType}, from ${d(s.terms.plan.planStartDate)}`}
                        </p>
                        {s.summary.nextDue && (
                            <p className="mt-1 text-center font-medium">
                                Next due: {formatCurrency(num(s.summary.nextDue.amount))} on {d(s.summary.nextDue.date)}
                            </p>
                        )}
                    </section>
                )}

                <section>
                    <h2 className="mb-2 text-base font-semibold">Payments toward the price</h2>
                    <table className="w-full">
                        <thead>
                            <tr><Th>Date</Th><Th>Receipt</Th><Th>Description</Th><Th>Method</Th><Th right>Amount</Th><Th right>Total paid</Th></tr>
                        </thead>
                        <tbody>
                            {s.pricePayments.map((pay) => (
                                <tr key={pay.id} className="border-b border-neutral-200">
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5">{d(pay.date)}</td>
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5 font-mono">{pay.receiptNo}</td>
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5">
                                        {pay.description}
                                        {pay.status !== 'paid' && <span className="ml-1 font-semibold">({pay.status}, not counted)</span>}
                                        {pay.mine === false && <span className="ml-1 text-neutral-500">(earlier owner)</span>}
                                    </td>
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5">{methodLabel(pay.method)}</td>
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5 text-right tabular-nums">{formatCurrency(num(pay.amount))}</td>
                                    <td className="px-2 first:pl-0 last:pr-0 py-1.5 text-right tabular-nums">{formatCurrency(num(pay.runningTotal))}</td>
                                </tr>
                            ))}
                            {s.pricePayments.length === 0 && <tr><td colSpan={6} className="py-3 text-center text-neutral-500">No payments yet.</td></tr>}
                        </tbody>
                    </table>
                </section>

                {schedule.length > 0 && (
                    <section className="break-inside-avoid">
                        <h2 className="mb-2 text-base font-semibold">Installment schedule</h2>
                        <table className="w-full">
                            <thead>
                                <tr><Th>#</Th><Th>Due date</Th><Th right>Amount</Th><Th right>Paid</Th><Th right>Balance</Th><Th>Status</Th></tr>
                            </thead>
                            <tbody>
                                {schedule.map((row) => (
                                    <tr key={row.number} className="border-b border-neutral-200">
                                        <td className="px-2 first:pl-0 last:pr-0 py-1">{row.number}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1">{d(row.dueDate)}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1 text-right tabular-nums">{formatCurrency(num(row.amount))}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1 text-right tabular-nums">{formatCurrency(num(row.paid))}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1 text-right tabular-nums">{formatCurrency(num(row.balance))}</td>
                                        <td className={`px-2 first:pl-0 last:pr-0 py-1 ${row.status === 'overdue' ? 'font-semibold' : ''}`}>{SCHEDULE_LABEL[row.status] ?? row.status}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                {s.otherPayments.length > 0 && (
                    <section>
                        <h2 className="mb-2 text-base font-semibold">Other payments</h2>
                        <table className="w-full">
                            <thead><tr><Th>Date</Th><Th>Receipt</Th><Th>For</Th><Th right>Amount</Th></tr></thead>
                            <tbody>
                                {s.otherPayments.map((pay) => (
                                    <tr key={pay.id} className="border-b border-neutral-200">
                                        <td className="px-2 first:pl-0 last:pr-0 py-1.5">{d(pay.date)}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1.5 font-mono">{pay.receiptNo}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1.5">{typeLabel(pay.type)}: {pay.description}</td>
                                        <td className="px-2 first:pl-0 last:pr-0 py-1.5 text-right tabular-nums">{formatCurrency(num(pay.amount))}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                )}

                {s.dues && s.dues.months.length > 0 && (
                    <section className="break-inside-avoid">
                        <h2 className="mb-2 text-base font-semibold">Monthly dues</h2>
                        <p className="mb-2">
                            Billed {formatCurrency(num(s.dues.billed))} · paid {formatCurrency(num(s.dues.paid))} ·{' '}
                            <span className="font-semibold">
                                {duesBalance > 0 ? `owed ${formatCurrency(duesBalance)}` : duesBalance < 0 ? `${formatCurrency(-duesBalance)} paid in advance` : 'nothing owed'}
                            </span>
                        </p>
                        <p className="text-neutral-600">
                            {s.dues.months.map((m) => `${monthName(m.period)}: ${m.status === 'paid' ? 'paid' : m.status === 'partial' ? 'part paid' : 'unpaid'}`).join(' · ')}
                        </p>
                    </section>
                )}

                <footer className="flex items-end justify-between gap-8 pt-6 text-xs text-neutral-600">
                    <p>This statement is generated from the society's records on {formatDateTime(s.generatedAt)}. Please report any difference within 15 days.</p>
                    <div className="w-48 shrink-0 border-t border-neutral-900 pt-1 text-center">Authorised signature &amp; stamp</div>
                </footer>
            </article>
        </div>
    );
};

const Fig = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
    <div>
        <p className="text-xs text-neutral-500">{label}</p>
        <p className={`tabular-nums ${strong ? 'text-lg font-bold' : 'font-semibold'}`}>{value}</p>
    </div>
);

export default StatementPage;
