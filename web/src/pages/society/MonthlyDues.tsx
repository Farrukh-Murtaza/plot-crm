import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Mail, Printer, Undo2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, TextField } from '../../components/ui';
import {
    openDuesBills, useDuesPreview, useDuesRuns, useEmailDuesBills, useOutstandingDues, useRunBilling, useUndoRun,
    type DuesRun, type OutstandingDues,
} from '../../api/society';
import { useAddPayment } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { AddPaymentForm } from '../../forms';
import { formatDate } from '../../utils/helper';
import { entryNo, formatAmount, monthName } from '../../utils/accounting';

const currentPeriod = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const plotName = (p: OutstandingDues['property']) => `Plot ${p.block ? `${p.block}-` : ''}${p.number}`;

/** Bill a month to every owned plot, see who owes, and collect. */
export const MonthlyDues = () => {
    const { can } = useAuth();
    const [period, setPeriod] = useState(currentPeriod);
    const [confirming, setConfirming] = useState(false);
    const [collecting, setCollecting] = useState<OutstandingDues | null>(null);
    const [emailing, setEmailing] = useState<DuesRun | null>(null);
    const [printError, setPrintError] = useState<string | null>(null);
    const preview = useDuesPreview(period);
    const { data: runs = [] } = useDuesRuns();
    const { data: outstanding = [], isLoading: loadingOwed } = useOutstandingDues();
    const run = useRunBilling();
    const undo = useUndoRun();
    const addPayment = useAddPayment();
    const email = useEmailDuesBills();
    const print = (runId: string, propertyIds?: string[]) => {
        setPrintError(null);
        openDuesBills(runId, propertyIds).catch((e) => setPrintError(errorMessage(e)));
    };
    const p = preview.data;
    const rate = Number(p?.ratePerMarla ?? 0);
    const totalOwed = outstanding.reduce((s, r) => s + Number(r.balance), 0);

    return (
        <DashboardLayout title="Monthly Dues" icon={CalendarClock}>
            <p className="mb-6 max-w-3xl text-sm text-muted-foreground">
                Development / maintenance dues are billed to every plot that has an owner, by plot size. Billing a month posts it to the books;
                payments are recorded as "Monthly Dues" and settle the oldest month first.
            </p>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
                {can('billing:write') && (
                    <Card className="p-6">
                        <h2 className="mb-4 text-lg font-semibold text-foreground">Bill a month</h2>
                        <TextField label="Month" type="month" value={period} onChange={(e) => { setPeriod(e.target.value); run.reset(); }} />
                        <div className="mt-4 space-y-1 text-sm">
                            {preview.isLoading && <p className="text-muted-foreground">Checking…</p>}
                            {preview.error && <p className="text-danger">{errorMessage(preview.error)}</p>}
                            {p && rate === 0 && (
                                <p className="text-warning">
                                    No dues rate is set. Set the rate per marla in <Link to="/settings" className="underline">Settings</Link> first.
                                </p>
                            )}
                            {p && rate > 0 && (
                                <>
                                    <Row label="Rate" value={`${formatAmount(rate)} per marla`} />
                                    <Row label="Plots with an owner" value={String(p.plotCount)} />
                                    <Row label="Due on" value={formatDate(day(p.dueDate)!)} />
                                    <Row label="Total" value={formatAmount(p.total)} strong />
                                </>
                            )}
                            {p?.alreadyBilled && <p className="pt-2 text-success">{monthName(period)} has already been billed.</p>}
                        </div>
                        {run.error && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(run.error)}</p>}
                        <Button
                            className="mt-4 w-full"
                            disabled={!p || rate === 0 || p.alreadyBilled || p.plotCount === 0}
                            onClick={() => setConfirming(true)}
                        >
                            Bill {period ? monthName(period) : ''}
                        </Button>
                    </Card>
                )}

                <Card className="overflow-hidden">
                    <h2 className="px-6 pt-6 text-lg font-semibold text-foreground">Months billed</h2>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-border text-xs text-muted-foreground">
                                    <th className="px-6 py-3 text-left">Month</th>
                                    <th className="px-4 py-3 text-right">Plots</th>
                                    <th className="px-4 py-3 text-right">Rate / marla</th>
                                    <th className="px-4 py-3 text-right">Total</th>
                                    <th className="px-4 py-3 text-left">Voucher</th>
                                    <th className="px-4 py-3" />
                                </tr>
                            </thead>
                            <tbody>
                                {runs.map((r, i) => (
                                    <tr key={r.id} className="border-b border-border/50">
                                        <td className="whitespace-nowrap px-6 py-2 font-medium text-foreground">
                                            {monthName(r.period)}
                                            <p className="text-xs font-normal text-muted-foreground" title={r.createdBy ? `Billed by ${r.createdBy.name}` : undefined}>Due {formatDate(day(r.dueDate)!)}</p>
                                        </td>
                                        <td className="px-4 py-2 text-right tabular-nums">{r.plotCount}</td>
                                        <td className="px-4 py-2 text-right tabular-nums">{formatAmount(r.ratePerMarla)}</td>
                                        <td className="px-4 py-2 text-right tabular-nums">{formatAmount(r.total)}</td>
                                        <td className="whitespace-nowrap px-4 py-2">
                                            {r.journalEntry && <Link to={`/vouchers/${r.journalEntry.id}`} className="font-mono text-primary hover:underline">{entryNo(r.journalEntry.entryNo)}</Link>}
                                        </td>
                                        <td className="whitespace-nowrap px-4 py-2 text-right">
                                            <button type="button" onClick={() => print(r.id)} title="Print all bills for this month (two to an A4 page)" aria-label={`Print ${monthName(r.period)} bills`}
                                                className="mr-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                                                <Printer size={14} /> Print
                                            </button>
                                            {can('billing:write') && (
                                                <button type="button" onClick={() => { email.reset(); setEmailing(r); }} title="Email each owner their bill" aria-label={`Email ${monthName(r.period)} bills`}
                                                    className="mr-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                                                    <Mail size={14} /> Email
                                                </button>
                                            )}
                                            {i === 0 && can('billing:write') && (
                                                <button
                                                    type="button"
                                                    onClick={() => { if (window.confirm(`Undo the ${monthName(r.period)} billing? Its entry is reversed and the charges removed.`)) undo.mutate(r.id); }}
                                                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-danger"
                                                    title="Only possible before any dues are collected"
                                                >
                                                    <Undo2 size={14} /> Undo
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {runs.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">No months billed yet.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    {undo.error && <p role="alert" className="px-6 pb-4 text-sm text-danger">{errorMessage(undo.error)}</p>}
                    {printError && <p role="alert" className="px-6 pb-4 text-sm text-danger">Couldn't open the bills: {printError}</p>}
                </Card>
            </div>

            <Card className="mt-6 overflow-hidden">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-6">
                    <h2 className="text-lg font-semibold text-foreground">Who owes</h2>
                    <p className="text-sm text-muted-foreground">
                        {outstanding.length} plot{outstanding.length === 1 ? '' : 's'} · <span className="font-medium text-danger">{formatAmount(totalOwed)}</span> outstanding
                    </p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-6 py-3 text-left">Plot</th>
                                <th className="px-4 py-3 text-left">Owner</th>
                                <th className="px-4 py-3 text-right">Months unpaid</th>
                                <th className="px-4 py-3 text-left">Since</th>
                                <th className="px-4 py-3 text-right">Owed</th>
                                <th className="px-4 py-3" />
                            </tr>
                        </thead>
                        <tbody>
                            {loadingOwed && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {outstanding.map((r) => (
                                <tr key={r.propertyId} className="border-b border-border/50">
                                    <td className="px-6 py-2">
                                        <Link to={`/properties/${r.property.id}`} className="font-medium text-foreground hover:text-primary hover:underline">{plotName(r.property)}</Link>
                                        <span className="ml-1 text-xs text-muted-foreground">{r.property.size} marla</span>
                                    </td>
                                    <td className="px-4 py-2">
                                        {r.owner ? <>{r.owner.name}<p className="text-xs text-muted-foreground">{r.owner.phone}</p></> : <span className="text-muted-foreground">No owner now</span>}
                                    </td>
                                    <td className={`px-4 py-2 text-right tabular-nums ${r.unpaidMonths >= 3 ? 'font-semibold text-danger' : ''}`}>{r.unpaidMonths}</td>
                                    <td className="px-4 py-2 text-muted-foreground">{r.oldestUnpaid ? monthName(r.oldestUnpaid) : '—'}</td>
                                    <td className="px-4 py-2 text-right font-medium tabular-nums text-danger">{formatAmount(r.balance)}</td>
                                    <td className="px-4 py-2 text-right">
                                        {can('payments:write') && (
                                            <Button variant="secondary" onClick={() => { addPayment.reset(); setCollecting(r); }}>Receive</Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                            {!loadingOwed && outstanding.length === 0 && (
                                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Nobody owes dues.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal isOpen={confirming} onClose={() => setConfirming(false)} title={`Bill ${monthName(period)}?`} maxWidth="md">
                {p && (
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            {p.plotCount} plot owners will be billed a total of <span className="font-semibold">{formatAmount(p.total)}</span>,
                            due on {formatDate(day(p.dueDate)!)}. This is posted to the books. It can be undone only until the first dues are received.
                        </p>
                        {run.error && <p role="alert" className="text-sm text-danger">{errorMessage(run.error)}</p>}
                        <div className="flex gap-3 border-t border-border pt-4">
                            <Button variant="secondary" className="flex-1" onClick={() => setConfirming(false)}>Cancel</Button>
                            <Button className="flex-1" loading={run.isPending} onClick={() => run.mutate(period, { onSuccess: () => setConfirming(false) })}>Bill Month</Button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={!!emailing} onClose={() => setEmailing(null)} title={emailing ? `Email ${monthName(emailing.period)} bills` : ''} maxWidth="md">
                {emailing && !email.data && (
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            Each of the {emailing.plotCount} owner{emailing.plotCount === 1 ? '' : 's'} with an email address on file gets their own bill as a PDF.
                            Owners without an email are listed afterwards, so you can print theirs.
                        </p>
                        {email.error && <p role="alert" className="text-sm text-danger">{errorMessage(email.error)}</p>}
                        <div className="flex gap-3 border-t border-border pt-4">
                            <Button variant="secondary" className="flex-1" onClick={() => setEmailing(null)}>Cancel</Button>
                            <Button className="flex-1" loading={email.isPending} onClick={() => email.mutate(emailing.id)}>Send bills</Button>
                        </div>
                    </div>
                )}
                {emailing && email.data && (
                    <div className="space-y-4 text-sm">
                        <p className="text-foreground">
                            <span className="font-semibold">{email.data.sent.length}</span> bill{email.data.sent.length === 1 ? '' : 's'} emailed
                            {email.data.noEmail.length > 0 && <>; <span className="font-semibold">{email.data.noEmail.length}</span> owner{email.data.noEmail.length === 1 ? ' has' : 's have'} no email</>}.
                        </p>
                        {email.data.failed && (
                            <p role="alert" className="text-danger">
                                Stopped at {email.data.failed.plot} ({email.data.failed.owner}): {email.data.failed.error}. Bills after it were not sent.
                            </p>
                        )}
                        {email.data.noEmail.length > 0 && (
                            <div>
                                <p className="mb-1 font-medium text-foreground">To print and deliver by hand</p>
                                <ul className="max-h-48 space-y-0.5 overflow-auto text-muted-foreground">
                                    {email.data.noEmail.map((x) => <li key={x.propertyId}>Plot {x.plot} · {x.owner}</li>)}
                                </ul>
                            </div>
                        )}
                        <div className="flex gap-3 border-t border-border pt-4">
                            <Button variant="secondary" className="flex-1" onClick={() => setEmailing(null)}>Close</Button>
                            {email.data.noEmail.length > 0 && (
                                <Button className="flex flex-1 items-center justify-center gap-2" onClick={() => print(emailing.id, email.data!.noEmail.map((x) => x.propertyId))}>
                                    <Printer size={16} /> Print these {email.data.noEmail.length}
                                </Button>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={!!collecting} onClose={() => setCollecting(null)} title={collecting ? `Receive dues: ${plotName(collecting.property)}` : ''} maxWidth="md">
                {collecting && (
                    <>
                        {addPayment.error && <p role="alert" className="mb-4 text-sm text-danger">{errorMessage(addPayment.error)}</p>}
                        <AddPaymentForm
                            initial={{
                                type: 'maintenance',
                                amount: Number(collecting.balance),
                                description: collecting.oldestUnpaid ? `Monthly dues from ${monthName(collecting.oldestUnpaid)}` : 'Monthly dues',
                            }}
                            onSave={(payment) => addPayment.mutate({ propertyId: collecting.property.id, payment }, { onSuccess: () => setCollecting(null) })}
                            onCancel={() => setCollecting(null)}
                            isLoading={addPayment.isPending}
                        />
                    </>
                )}
            </Modal>
        </DashboardLayout>
    );
};

const Row = ({ label, value, strong }: { label: string; value: string; strong?: boolean }) => (
    <div className={`flex justify-between ${strong ? 'border-t border-border pt-2 font-semibold text-foreground' : 'text-muted-foreground'}`}>
        <span>{label}</span>
        <span className="tabular-nums">{value}</span>
    </div>
);

export default MonthlyDues;
