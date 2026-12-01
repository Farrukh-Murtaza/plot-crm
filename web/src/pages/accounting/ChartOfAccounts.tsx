import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronDown, ChevronRight, Lock, Pencil, Plus, Search } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import { useAccounts, useCreateAccount, useUpdateAccount, type ApiAccount } from '../../api/accounting';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatAmount, TYPE_LABELS } from '../../utils/accounting';

type Dialog = { mode: 'add'; parentId?: string } | { mode: 'edit'; account: ApiAccount } | null;

/** Accounts in tree order (parent, then its children), with their depth. */
const treeOrder = (accounts: ApiAccount[]) => {
    const children = new Map<string | null, ApiAccount[]>();
    for (const a of accounts) children.set(a.parentId, [...(children.get(a.parentId) ?? []), a]);
    const ids = new Set(accounts.map((a) => a.id));
    const out: { account: ApiAccount; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) => {
        for (const a of (children.get(parentId) ?? []).sort((x, y) => x.code.localeCompare(y.code))) {
            out.push({ account: a, depth });
            walk(a.id, depth + 1);
        }
    };
    walk(null, 0);
    // An active account under an inactive (hidden) group is shown at the top level.
    for (const a of accounts) {
        if (a.parentId && !ids.has(a.parentId)) {
            out.push({ account: a, depth: 0 });
            walk(a.id, 1);
        }
    }
    return out;
};

export const ChartOfAccounts = () => {
    const { can } = useAuth();
    const canWrite = can('accounts:write');
    const [showInactive, setShowInactive] = useState(false);
    const [search, setSearch] = useState('');
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [dialog, setDialog] = useState<Dialog>(null);
    const { data: accounts = [], isLoading, error } = useAccounts(showInactive);

    const rows = useMemo(() => {
        const ordered = treeOrder(accounts);
        const term = search.trim().toLowerCase();
        if (term) return ordered.filter(({ account: a }) => a.code.includes(term) || a.name.toLowerCase().includes(term));
        // Hide rows under a collapsed group.
        const hiddenUnder = new Set<string>();
        return ordered.filter(({ account: a }) => {
            if (a.parentId && (collapsed.has(a.parentId) || hiddenUnder.has(a.parentId))) {
                hiddenUnder.add(a.id);
                return false;
            }
            return true;
        });
    }, [accounts, search, collapsed]);

    const toggle = (id: string) =>
        setCollapsed((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    return (
        <DashboardLayout title="Chart of Accounts" icon={BookOpen}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">
                    Balances include everything posted to date. Click an account to open its ledger.
                </p>
                {canWrite && (
                    <Button className="flex items-center gap-2" onClick={() => setDialog({ mode: 'add' })}>
                        <Plus size={18} /> Add Account
                    </Button>
                )}
            </div>

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                    <TextField icon={Search} placeholder="Search by code or name..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <label className="flex items-center gap-2 text-sm text-muted-foreground">
                    <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} className="h-4 w-4 accent-(--primary)" />
                    Show inactive accounts
                </label>
            </div>

            {error && <p className="mb-4 text-sm text-danger">Couldn't load accounts: {errorMessage(error)}</p>}

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-4 py-3 text-left">Code</th>
                                <th className="px-4 py-3 text-left">Account</th>
                                <th className="px-4 py-3 text-left">Type</th>
                                <th className="px-4 py-3 text-right">Balance (PKR)</th>
                                {canWrite && <th className="px-4 py-3 text-right">Actions</th>}
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && (
                                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">Loading…</td></tr>
                            )}
                            {rows.map(({ account: a, depth }) => (
                                <tr key={a.id} className={`border-b border-border/50 ${a.isGroup ? 'bg-muted/40' : 'hover:bg-muted/30'} ${a.isActive ? '' : 'opacity-60'}`}>
                                    <td className="px-4 py-2 font-mono text-muted-foreground">{a.code}</td>
                                    <td className="px-4 py-2">
                                        <div className="flex items-center gap-1" style={{ paddingLeft: depth * 20 }}>
                                            {a.isGroup ? (
                                                <button
                                                    type="button"
                                                    onClick={() => toggle(a.id)}
                                                    className="flex items-center gap-1 font-semibold text-foreground"
                                                    aria-expanded={!collapsed.has(a.id)}
                                                >
                                                    {collapsed.has(a.id) ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                                                    {a.name}
                                                </button>
                                            ) : (
                                                <Link to={`/accounts/${a.id}`} className="pl-5 text-foreground hover:text-primary hover:underline">
                                                    {a.name}
                                                </Link>
                                            )}
                                            {a.isSystem && (
                                                <span title="Used by automatic posting" className="text-muted-foreground"><Lock size={12} /></span>
                                            )}
                                            {!a.isActive && <span className="ml-2 text-xs text-muted-foreground">(inactive)</span>}
                                        </div>
                                        {a.description && <p className="text-xs text-muted-foreground" style={{ paddingLeft: depth * 20 + 20 }}>{a.description}</p>}
                                    </td>
                                    <td className="px-4 py-2 text-muted-foreground">{TYPE_LABELS[a.type]}</td>
                                    <td className={`px-4 py-2 text-right tabular-nums ${a.isGroup ? 'font-semibold' : ''} ${Number(a.balance) < 0 ? 'text-danger' : 'text-foreground'}`}>
                                        {Number(a.balance) === 0 ? '—' : formatAmount(a.balance)}
                                    </td>
                                    {canWrite && (
                                        <td className="px-4 py-2 text-right whitespace-nowrap">
                                            {a.isGroup && (
                                                <button
                                                    type="button"
                                                    onClick={() => setDialog({ mode: 'add', parentId: a.id })}
                                                    className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                                    title={`Add an account under ${a.name}`}
                                                    aria-label={`Add an account under ${a.name}`}
                                                >
                                                    <Plus size={16} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setDialog({ mode: 'edit', account: a })}
                                                className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                                                title="Edit"
                                                aria-label={`Edit ${a.name}`}
                                            >
                                                <Pencil size={16} />
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            ))}
                            {!isLoading && rows.length === 0 && (
                                <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No accounts match.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal
                isOpen={!!dialog}
                onClose={() => setDialog(null)}
                title={dialog?.mode === 'edit' ? `Edit ${dialog.account.code} ${dialog.account.name}` : 'Add Account'}
                maxWidth="md"
            >
                {dialog?.mode === 'add' && (
                    <AddAccountForm accounts={accounts} parentId={dialog.parentId} onDone={() => setDialog(null)} />
                )}
                {dialog?.mode === 'edit' && <EditAccountForm account={dialog.account} onDone={() => setDialog(null)} />}
            </Modal>
        </DashboardLayout>
    );
};

const AddAccountForm = ({ accounts, parentId: initialParent, onDone }: { accounts: ApiAccount[]; parentId?: string; onDone: () => void }) => {
    const create = useCreateAccount();
    // Codes must be unique across inactive accounts too.
    const { data: everyAccount = accounts } = useAccounts(true);
    const groups = accounts.filter((a) => a.isGroup && a.isActive);
    // Suggest the next free code under a group, e.g. 1121 → 1122.
    const suggestCode = (pid: string) => {
        const p = groups.find((g) => g.id === pid);
        if (!p) return '';
        const siblings = everyAccount.filter((a) => a.parentId === pid).map((a) => Number(a.code)).filter(Number.isFinite);
        const step = p.code.endsWith('000') ? 100 : p.code.endsWith('00') ? 10 : 1;
        return String(siblings.length ? Math.max(...siblings) + step : Number(p.code) + step);
    };

    const [parentId, setParentId] = useState(initialParent ?? '');
    // Until the user types a code, show the suggestion for the chosen group (it updates as data loads).
    const [typedCode, setTypedCode] = useState<string | null>(null);
    const code = typedCode ?? suggestCode(parentId);
    const [name, setName] = useState('');
    const [isGroup, setIsGroup] = useState(false);
    const [description, setDescription] = useState('');
    const parent = groups.find((g) => g.id === parentId);

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                create.mutate(
                    { parentId, code: code.trim(), name: name.trim(), isGroup, description: description.trim() || undefined },
                    { onSuccess: onDone },
                );
            }}
        >
            <Select
                label="Under group"
                value={parentId}
                onChange={(e) => {
                    setParentId(e.target.value);
                }}
                options={groups.map((g) => ({ value: g.id, label: `${g.code} ${g.name}` }))}
                required
            />
            {parent && <p className="-mt-2 text-xs text-muted-foreground">Type: {TYPE_LABELS[parent.type]} (taken from the group)</p>}
            <div className="grid grid-cols-3 gap-4">
                <TextField label="Code" value={code} onChange={(e) => setTypedCode(e.target.value)} placeholder="e.g. 1122" required />
                <div className="col-span-2">
                    <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Bank - Meezan" required />
                </div>
            </div>
            <TextField label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            <label className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={isGroup} onChange={(e) => setIsGroup(e.target.checked)} className="h-4 w-4 accent-(--primary)" />
                This is a group (holds other accounts; nothing is posted to it directly)
            </label>
            {create.error && <p role="alert" className="text-sm text-danger">{errorMessage(create.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onDone}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={create.isPending} disabled={!parentId}>Add Account</Button>
            </div>
        </form>
    );
};

const EditAccountForm = ({ account, onDone }: { account: ApiAccount; onDone: () => void }) => {
    const update = useUpdateAccount();
    const [name, setName] = useState(account.name);
    const [description, setDescription] = useState(account.description ?? '');

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                update.mutate({ id: account.id, name: name.trim(), description: description.trim() || null }, { onSuccess: onDone });
            }}
        >
            <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <TextField label="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
            {update.error && <p role="alert" className="text-sm text-danger">{errorMessage(update.error)}</p>}
            <div className="flex flex-wrap gap-3 border-t border-border pt-4">
                {!account.isSystem && (
                    <Button
                        type="button"
                        variant={account.isActive ? 'ghost' : 'secondary'}
                        className={account.isActive ? 'text-danger hover:bg-danger/10' : ''}
                        loading={update.isPending && update.variables?.isActive !== undefined}
                        onClick={() => update.mutate({ id: account.id, isActive: !account.isActive }, { onSuccess: onDone })}
                        title={account.isActive ? 'Hide it from forms; its history stays' : undefined}
                    >
                        {account.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                )}
                <div className="flex flex-1 justify-end gap-3">
                    <Button type="button" variant="secondary" onClick={onDone}>Cancel</Button>
                    <Button type="submit" loading={update.isPending && update.variables?.isActive === undefined}>Save</Button>
                </div>
            </div>
        </form>
    );
};

export default ChartOfAccounts;
