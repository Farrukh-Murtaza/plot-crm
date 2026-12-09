import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { HardHat, Pencil, Plus, Receipt, Trash2 } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import {
    useAssignPlots, useDeleteProject, usePayBill, useProject, useProjects, useRecordBill, type Bill,
} from '../../api/society';
import { usePropertyList } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { day } from '../../api/mappers';
import { useAuth } from '../../auth/useAuth';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { RecordExpenseForm } from '../../forms/RecordExpenseForm';
import { PayBillForm } from '../../forms/PayBillForm';
import { formatDate } from '../../utils/helper';
import { formatAmount } from '../../utils/accounting';
import { BillsTable } from './BillsTable';
import { ManageExpenseModal } from './ManageExpenseModal';
import { BudgetBar } from './BudgetBar';
import { ProjectForm } from './ProjectForm';
import { STATUS_LABEL, STATUS_STYLE } from './projectStatus';

type Dialog = 'edit' | 'addWork' | 'expense' | 'assign' | 'delete' | null;

export const ProjectDetail = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { can } = useAuth();
    const [managing, setManaging] = useState<string | null>(null);
    const { data: p, isLoading, error } = useProject(id);
    const { data: projects = [] } = useProjects();
    const record = useRecordBill();
    const pay = usePayBill();
    const remove = useDeleteProject();
    const [dialog, setDialog] = useState<Dialog>(null);
    const [paying, setPaying] = useState<Bill | null>(null);

    if (isLoading) return <FullPageSpinner />;
    const canWrite = can('projects:write');
    const close = () => { record.reset(); remove.reset(); setDialog(null); };
    const plotTotal = p ? Object.values(p.plotsByStatus).reduce((s, n) => s + (n ?? 0), 0) : 0;
    const owed = p ? p.bills.reduce((s, b) => s + Number(b.balance), 0) : 0;

    return (
        <DashboardLayout title={p?.name ?? 'Project'} icon={HardHat} onBack={() => navigate('/projects')}>
            {!p ? (
                <p className="text-danger">Couldn't load this project: {errorMessage(error)}</p>
            ) : (
                <div className="space-y-6">
                    <Card className="p-6">
                        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                                    <span className="text-sm text-muted-foreground">
                                        {p.kind === 'PHASE' ? 'Phase' : 'Development work'}
                                        {p.parent && <> in <Link to={`/projects/${p.parent.id}`} className="text-primary hover:underline">{p.parent.name}</Link></>}
                                    </span>
                                </div>
                                {p.description && <p className="mt-2 text-foreground">{p.description}</p>}
                                {(p.startDate || p.endDate) && (
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {p.startDate ? formatDate(day(p.startDate)!) : '…'} to {p.endDate ? formatDate(day(p.endDate)!) : '…'}
                                    </p>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {can('expenses:write') && (
                                    <Button onClick={() => setDialog('expense')}><Receipt size={16} className="mr-2" /> Record Expense</Button>
                                )}
                                {canWrite && <Button variant="secondary" onClick={() => setDialog('edit')}><Pencil size={16} className="mr-2" /> Edit</Button>}
                                {canWrite && (
                                    <button type="button" onClick={() => setDialog('delete')} className="rounded-lg p-2 text-muted-foreground hover:bg-danger/10 hover:text-danger" aria-label="Delete project">
                                        <Trash2 size={18} />
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
                            <Figure label="Budget" value={p.budget ? formatAmount(p.budget) : '—'} />
                            <Figure label="Spent" value={formatAmount(p.spent)} />
                            <Figure label="Paid to vendors" value={formatAmount(p.paid)} />
                            <Figure label="Still owed" value={formatAmount(owed)} danger={owed > 0} />
                        </div>
                        <div className="mt-4"><BudgetBar budget={p.budget} spent={p.spent} /></div>
                    </Card>

                    {p.kind === 'PHASE' && (
                        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                            <Card className="p-6">
                                <div className="mb-4 flex items-center justify-between">
                                    <h2 className="text-lg font-semibold text-foreground">Plots ({plotTotal})</h2>
                                    {canWrite && <Button variant="secondary" onClick={() => setDialog('assign')}>Assign plots</Button>}
                                </div>
                                {plotTotal === 0 ? (
                                    <p className="text-sm text-muted-foreground">No plots in this phase yet. Assign them by block.</p>
                                ) : (
                                    <div className="grid grid-cols-2 gap-3 text-sm">
                                        {(['available', 'reserved', 'sold', 'pending'] as const).map((s) => (
                                            <div key={s} className="rounded-lg bg-muted p-3">
                                                <p className="capitalize text-muted-foreground">{s}</p>
                                                <p className="text-lg font-semibold text-foreground">{p.plotsByStatus[s] ?? 0}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </Card>
                            <Card className="p-6">
                                <div className="mb-4 flex items-center justify-between">
                                    <h2 className="text-lg font-semibold text-foreground">Development Works</h2>
                                    {canWrite && <Button variant="secondary" onClick={() => setDialog('addWork')}><Plus size={16} className="mr-1" /> Add</Button>}
                                </div>
                                {p.children.length === 0 && <p className="text-sm text-muted-foreground">None yet, e.g. roads, sewerage, electrification.</p>}
                                <ul className="space-y-4">
                                    {p.children.map((w) => (
                                        <li key={w.id}>
                                            <div className="mb-1 flex items-center justify-between text-sm">
                                                <Link to={`/projects/${w.id}`} className="font-medium text-foreground hover:text-primary hover:underline">{w.name}</Link>
                                                <span className={`rounded px-2 py-0.5 text-xs ${STATUS_STYLE[w.status]}`}>{STATUS_LABEL[w.status]}</span>
                                            </div>
                                            <BudgetBar budget={w.budget} spent={w.spent} />
                                        </li>
                                    ))}
                                </ul>
                            </Card>
                        </div>
                    )}

                    <Card className="overflow-hidden">
                        <h2 className="px-6 pt-6 text-lg font-semibold text-foreground">Expenses{p.children.length ? ' (including its works)' : ''}</h2>
                        <BillsTable bills={p.bills} showProject={p.children.length > 0} onPay={can('expenses:write') ? setPaying : undefined} onManage={(b) => setManaging(b.id)} empty="No expenses recorded for this project yet." />
                    </Card>
                </div>
            )}

            {p && (
                <>
                    <Modal isOpen={dialog === 'edit'} onClose={close} title={`Edit ${p.name}`} maxWidth="lg">
                        {dialog === 'edit' && <ProjectForm projects={projects} project={p} onDone={close} />}
                    </Modal>
                    <Modal isOpen={dialog === 'addWork'} onClose={close} title={`Add development work to ${p.name}`} maxWidth="lg">
                        {dialog === 'addWork' && <ProjectForm projects={projects} parentId={p.id} onDone={close} />}
                    </Modal>
                    <Modal isOpen={dialog === 'expense'} onClose={close} title={`Record Expense: ${p.name}`} maxWidth="2xl">
                        {dialog === 'expense' && (
                            <RecordExpenseForm
                                projectId={p.id}
                                onSave={(input) => record.mutate(input, { onSuccess: close })}
                                onCancel={close}
                                isLoading={record.isPending}
                                error={record.error ? errorMessage(record.error) : null}
                            />
                        )}
                    </Modal>
                    <Modal isOpen={dialog === 'assign'} onClose={close} title={`Assign plots to ${p.name}`} maxWidth="md">
                        {dialog === 'assign' && <AssignPlotsForm projectId={p.id} onDone={close} />}
                    </Modal>
                    <Modal isOpen={dialog === 'delete'} onClose={close} title={`Delete ${p.name}?`} maxWidth="md">
                        <p className="text-sm text-muted-foreground">
                            Only a project with no plots, works or expenses can be deleted. Otherwise mark it Completed.
                        </p>
                        {remove.error && <p role="alert" className="mt-3 text-sm text-danger">{errorMessage(remove.error)}</p>}
                        <div className="mt-4 flex gap-3 border-t border-border pt-4">
                            <Button variant="secondary" className="flex-1" onClick={close}>Cancel</Button>
                            <Button variant="danger" className="flex-1" loading={remove.isPending} onClick={() => remove.mutate(p.id, { onSuccess: () => navigate('/projects') })}>Delete</Button>
                        </div>
                    </Modal>
                    <Modal isOpen={!!paying} onClose={() => { pay.reset(); setPaying(null); }} title="Pay Bill" maxWidth="lg">
                        {paying && (
                            <PayBillForm
                                bill={paying}
                                onSave={(input) => pay.mutate({ id: paying.id, ...input }, { onSuccess: () => setPaying(null) })}
                                onCancel={() => { pay.reset(); setPaying(null); }}
                                isLoading={pay.isPending}
                                error={pay.error ? errorMessage(pay.error) : null}
                            />
                        )}
                    </Modal>
                    {managing && <ManageExpenseModal billId={managing} onClose={() => setManaging(null)} />}
                </>
            )}
        </DashboardLayout>
    );
};

const Figure = ({ label, value, danger }: { label: string; value: string; danger?: boolean }) => (
    <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`text-lg font-bold tabular-nums ${danger ? 'text-danger' : 'text-foreground'}`}>{value}</p>
    </div>
);

const ANY_BLOCK = '__any__';
const NO_BLOCK = '__none__';

/** "1-40, 45, 50-60" → a test for a plot number. Empty = every number. Null = can't read it. */
const parseNumbers = (text: string): ((n: string) => boolean) | null => {
    if (!text.trim()) return () => true;
    const parts = text.split(',').map((t) => t.trim()).filter(Boolean);
    const singles = new Set<string>();
    const ranges: [number, number][] = [];
    for (const part of parts) {
        const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
        if (range) ranges.push([Number(range[1]), Number(range[2])]);
        else if (/^[\w-]+$/.test(part)) singles.add(part.toLowerCase());
        else return null;
    }
    return (n) => singles.has(n.toLowerCase()) || ranges.some(([a, b]) => /^\d+$/.test(n) && Number(n) >= Math.min(a, b) && Number(n) <= Math.max(a, b));
};

/** Put plots into this phase: a block, a list or range of plot numbers, or both. */
const AssignPlotsForm = ({ projectId, onDone }: { projectId: string; onDone: () => void }) => {
    const { data: plots = [] } = usePropertyList();
    const assign = useAssignPlots();
    const blocks = useMemo(() => {
        const count = new Map<string, number>();
        for (const pl of plots) count.set(pl.block, (count.get(pl.block) ?? 0) + 1);
        return [...count.entries()].sort(([a], [b]) => a.localeCompare(b));
    }, [plots]);
    const [block, setBlock] = useState(ANY_BLOCK);
    const [numbers, setNumbers] = useState('');
    const [done, setDone] = useState<number | null>(null);

    const matchNumber = parseNumbers(numbers);
    const selected = matchNumber
        ? plots.filter((pl) =>
            (block === ANY_BLOCK || pl.block === (block === NO_BLOCK ? '' : block)) && matchNumber(pl.number))
        : [];
    const alreadyHere = selected.filter((pl) => pl.projectId === projectId).length;

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                assign.mutate({ id: projectId, propertyIds: selected.map((pl) => pl.id) }, { onSuccess: (r) => setDone(r.assigned) });
            }}
        >
            {blocks.length > 1 && (
                <Select
                    label="Block"
                    value={block}
                    onChange={(e) => { setBlock(e.target.value); setDone(null); }}
                    options={[
                        { value: ANY_BLOCK, label: 'Any block' },
                        ...blocks.map(([b, n]) => ({ value: b || NO_BLOCK, label: `${b ? `Block ${b}` : 'No block'}: ${n} plots` })),
                    ]}
                    placeholder=""
                />
            )}
            <TextField
                label="Plot numbers"
                value={numbers}
                onChange={(e) => { setNumbers(e.target.value); setDone(null); }}
                placeholder="e.g. 1-40, 45, 50-60 (empty = all)"
                helperText={matchNumber ? undefined : 'Use numbers and ranges separated by commas, e.g. 1-40, 45'}
            />
            <p className="text-sm text-foreground">
                {selected.length} plot{selected.length === 1 ? '' : 's'} selected
                {alreadyHere ? ` (${alreadyHere} already in this phase)` : ''}. Plots in another phase move here.
            </p>
            {done !== null && <p className="text-sm text-success">{done} plot{done === 1 ? '' : 's'} assigned.</p>}
            {assign.error && <p role="alert" className="text-sm text-danger">{errorMessage(assign.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onDone}>{done !== null ? 'Done' : 'Cancel'}</Button>
                <Button type="submit" className="flex-1" loading={assign.isPending} disabled={!selected.length}>Assign {selected.length || ''}</Button>
            </div>
        </form>
    );
};

export default ProjectDetail;
