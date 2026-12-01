import { useState } from 'react';
import { CalendarRange, Lock, LockOpen, Plus, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, TextField } from '../../components/ui';
import { usePeriodAction, usePeriods, type FiscalPeriod } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { formatDate } from '../../utils/helper';
import { thisFiscalYear, thisMonth } from '../../utils/accounting';

type Confirm = { period: FiscalPeriod; action: 'close' | 'reopen' | 'delete' } | null;

const CONFIRM_TEXT = {
    close: 'Nothing can be posted with a date in this period once it is closed: no payments, vouchers, transfers or cancellations. Its figures are locked.',
    reopen: 'Reopening lets entries be posted into this period again, which changes figures you may already have reported.',
    delete: 'The period is removed from the list. No entries are affected.',
};

/** Close a month or year when its books are final; nothing can be posted into it after that. */
export const FiscalPeriods = () => {
    const { can } = useAuth();
    const canManage = can('periods:manage');
    const { data: periods = [], isLoading, error } = usePeriods();
    const action = usePeriodAction();
    const [adding, setAdding] = useState(false);
    const [confirm, setConfirm] = useState<Confirm>(null);
    const [form, setForm] = useState(() => {
        const fy = thisFiscalYear();
        return { name: fy.name, startDate: fy.from, endDate: fy.to };
    });

    const closeDialogs = () => {
        action.reset();
        setAdding(false);
        setConfirm(null);
    };

    return (
        <DashboardLayout title="Fiscal Periods" icon={CalendarRange}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <p className="max-w-2xl text-sm text-muted-foreground">
                    Close a month or year once its books are final. Nothing dated inside a closed period can be posted, so reported figures can't change by accident.
                </p>
                {canManage && (
                    <Button className="flex items-center gap-2" onClick={() => setAdding(true)}>
                        <Plus size={18} /> Add Period
                    </Button>
                )}
            </div>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            <Card className="overflow-hidden">
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="px-4 py-3 text-left">Period</th>
                            <th className="px-4 py-3 text-left">From</th>
                            <th className="px-4 py-3 text-left">To</th>
                            <th className="px-4 py-3 text-left">Status</th>
                            {canManage && <th className="px-4 py-3 text-right">Actions</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {isLoading && <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                        {periods.map((p) => (
                            <tr key={p.id} className="border-b border-border/50">
                                <td className="px-4 py-3 font-medium text-foreground">{p.name}</td>
                                <td className="px-4 py-3">{formatDate(day(p.startDate)!)}</td>
                                <td className="px-4 py-3">{formatDate(day(p.endDate)!)}</td>
                                <td className="px-4 py-3">
                                    {p.status === 'CLOSED' ? (
                                        <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                                            <Lock size={12} /> Closed{p.closedAt ? ` ${formatDate(p.closedAt)}` : ''}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 rounded bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                                            <LockOpen size={12} /> Open
                                        </span>
                                    )}
                                </td>
                                {canManage && (
                                    <td className="whitespace-nowrap px-4 py-3 text-right">
                                        {p.status === 'OPEN' ? (
                                            <>
                                                <Button variant="secondary" onClick={() => setConfirm({ period: p, action: 'close' })}>
                                                    <Lock size={14} className="mr-1" /> Close
                                                </Button>
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirm({ period: p, action: 'delete' })}
                                                    className="ml-2 rounded p-2 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                                                    aria-label={`Delete ${p.name}`}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </>
                                        ) : (
                                            <Button variant="ghost" onClick={() => setConfirm({ period: p, action: 'reopen' })}>
                                                <LockOpen size={14} className="mr-1" /> Reopen
                                            </Button>
                                        )}
                                    </td>
                                )}
                            </tr>
                        ))}
                        {!isLoading && periods.length === 0 && (
                            <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No periods yet. Everything is open for posting.</td></tr>
                        )}
                    </tbody>
                </table>
            </Card>

            <Modal isOpen={adding} onClose={closeDialogs} title="Add Period" maxWidth="md">
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        action.mutate({ action: 'create', ...form, name: form.name.trim() }, { onSuccess: closeDialogs });
                    }}
                >
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="secondary" onClick={() => { const fy = thisFiscalYear(); setForm({ name: fy.name, startDate: fy.from, endDate: fy.to }); }}>
                            This fiscal year (Jul–Jun)
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                                const m = thisMonth();
                                const name = new Date(`${m.from}T00:00:00`).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });
                                setForm({ name, startDate: m.from, endDate: m.to });
                            }}
                        >
                            This month
                        </Button>
                    </div>
                    <TextField label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
                    <div className="grid grid-cols-2 gap-4">
                        <TextField label="From" type="date" value={form.startDate} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} required />
                        <TextField label="To" type="date" value={form.endDate} onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} required />
                    </div>
                    {action.error && <p role="alert" className="text-sm text-danger">{errorMessage(action.error)}</p>}
                    <div className="flex gap-3 border-t border-border pt-4">
                        <Button type="button" variant="secondary" className="flex-1" onClick={closeDialogs}>Cancel</Button>
                        <Button type="submit" className="flex-1" loading={action.isPending}>Add Period</Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={!!confirm}
                onClose={closeDialogs}
                title={confirm ? `${confirm.action[0]!.toUpperCase()}${confirm.action.slice(1)} ${confirm.period.name}?` : ''}
                maxWidth="md"
            >
                {confirm && (
                    <div className="space-y-4">
                        <p className="text-sm text-muted-foreground">{CONFIRM_TEXT[confirm.action]}</p>
                        {action.error && <p role="alert" className="text-sm text-danger">{errorMessage(action.error)}</p>}
                        <div className="flex gap-3 border-t border-border pt-4">
                            <Button variant="secondary" className="flex-1" onClick={closeDialogs}>Cancel</Button>
                            <Button
                                variant={confirm.action === 'close' ? 'primary' : 'danger'}
                                className="flex-1"
                                loading={action.isPending}
                                onClick={() => action.mutate({ action: confirm.action, id: confirm.period.id }, { onSuccess: closeDialogs })}
                            >
                                {confirm.action === 'close' ? 'Close Period' : confirm.action === 'reopen' ? 'Reopen' : 'Delete'}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </DashboardLayout>
    );
};

export default FiscalPeriods;
