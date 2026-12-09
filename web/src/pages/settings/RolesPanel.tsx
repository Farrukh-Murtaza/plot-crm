import { useState } from 'react';
import { Copy, Lock, Plus, ShieldCheck, Trash2, Users } from 'lucide-react';
import { Button, Card, Modal, TextField } from '../../components/ui';
import { useDeleteRole, usePermissionCatalogue, useRoles, useSaveRole, type PermissionGroup, type RoleInfo } from '../../api/portal';
import { errorMessage } from '../../api/client';
import type { Permission } from '../../auth/AuthContext';
import { useUrlState } from '../../utils/useUrlState';

/** A role being edited. No id = not saved yet (new or duplicated). */
interface Draft {
    id?: string;
    name: string;
    description: string;
    permissions: Permission[];
}

const NEW_ROLE: Draft = { name: '', description: '', permissions: ['dashboard:view'] };

/** Settings → Roles & permissions: what each kind of staff login may do. */
export const RolesPanel = () => {
    const { data: roles = [], isLoading, error } = useRoles();
    const { data: groups = [] } = usePermissionCatalogue();
    const [selectedId, setSelectedId] = useUrlState('role', '');
    // An unsaved role (New / Duplicate) shows in the editor until it is saved or dropped.
    const [unsaved, setUnsaved] = useState<Draft | null>(null);

    const staffRoles = roles.filter((r) => r.kind === 'STAFF');
    const customerRole = roles.find((r) => r.kind === 'CUSTOMER');
    const selected = unsaved ? null : (roles.find((r) => r.id === selectedId) ?? staffRoles[0] ?? null);

    const open = (id: string) => {
        setUnsaved(null);
        setSelectedId(id);
    };

    return (
        <div className="grid items-start gap-6 lg:grid-cols-[280px_1fr]">
            <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                    <h2 className="font-semibold text-foreground">Roles</h2>
                    <Button variant="secondary" className="flex items-center gap-1.5 !px-3 !py-1.5 text-sm" onClick={() => setUnsaved({ ...NEW_ROLE })}>
                        <Plus size={16} /> New role
                    </Button>
                </div>
                {error && <p className="p-4 text-sm text-danger">{errorMessage(error)}</p>}
                {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
                <ul className="divide-y divide-border/60">
                    {unsaved && (
                        <li>
                            <RoleRow name={unsaved.name || 'New role'} users={0} active note="Not saved yet" />
                        </li>
                    )}
                    {[...staffRoles, ...(customerRole ? [customerRole] : [])].map((r) => (
                        <li key={r.id}>
                            <RoleRow name={r.name} users={r.users} locked={r.locked} active={!unsaved && selected?.id === r.id} onClick={() => open(r.id)} note={r.kind === 'CUSTOMER' ? 'Customer portal' : undefined} />
                        </li>
                    ))}
                </ul>
            </Card>

            {unsaved ? (
                <RoleEditor key="unsaved" draft={unsaved} groups={groups} onSaved={(id) => open(id)} onCancel={() => setUnsaved(null)} />
            ) : selected ? (
                selected.locked ? (
                    <LockedRole role={selected} groups={groups} onDuplicate={() => setUnsaved(copyOf(selected))} />
                ) : (
                    <RoleEditor
                        key={selected.id}
                        role={selected}
                        draft={{ id: selected.id, name: selected.name, description: selected.description ?? '', permissions: selected.permissions }}
                        groups={groups}
                        onSaved={open}
                        onDuplicate={() => setUnsaved(copyOf(selected))}
                        onDeleted={() => open('')}
                    />
                )
            ) : null}
        </div>
    );
};

const copyOf = (r: RoleInfo): Draft => ({ name: `Copy of ${r.name}`, description: r.description ?? '', permissions: r.kind === 'CUSTOMER' ? [] : r.permissions });

const RoleRow = ({ name, users, locked, active, note, onClick }: { name: string; users: number; locked?: boolean; active: boolean; note?: string; onClick?: () => void }) => (
    <button
        type="button"
        onClick={onClick}
        aria-current={active || undefined}
        className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${active ? 'bg-primary/10' : 'hover:bg-muted'}`}
    >
        <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-primary/20 text-primary' : 'bg-muted text-muted-foreground'}`}>
            {locked ? <Lock size={15} /> : <ShieldCheck size={15} />}
        </span>
        <span className="min-w-0 flex-1">
            <span className={`block truncate text-sm font-medium ${active ? 'text-primary' : 'text-foreground'}`}>{name}</span>
            {note && <span className="block truncate text-xs text-muted-foreground">{note}</span>}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground" title={`${users} user(s)`}>
            <Users size={13} /> {users}
        </span>
    </button>
);

/** Admin and Customer: shown, never edited. */
const LockedRole = ({ role, groups, onDuplicate }: { role: RoleInfo; groups: PermissionGroup[]; onDuplicate: () => void }) => (
    <Card className="p-6">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground"><Lock size={18} className="text-muted-foreground" /> {role.name}</h2>
            {role.kind === 'STAFF' && (
                <Button variant="secondary" className="flex items-center gap-2 !py-2 text-sm" onClick={onDuplicate}><Copy size={15} /> Duplicate</Button>
            )}
        </div>
        <p className="mb-5 text-sm text-muted-foreground">{role.description}</p>
        {role.kind === 'CUSTOMER' ? (
            <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-foreground">
                Customers sign in to the portal and see only their own plots, payments, statements and receipts. Create their logins from the Customers page.
            </p>
        ) : (
            <PermissionGrid groups={groups} value={role.permissions} readOnly />
        )}
    </Card>
);

interface EditorProps {
    role?: RoleInfo;
    draft: Draft;
    groups: PermissionGroup[];
    onSaved: (id: string) => void;
    onCancel?: () => void;
    onDuplicate?: () => void;
    onDeleted?: () => void;
}

const RoleEditor = ({ role, draft: initial, groups, onSaved, onCancel, onDuplicate, onDeleted }: EditorProps) => {
    const save = useSaveRole();
    const remove = useDeleteRole();
    const [draft, setDraft] = useState(initial);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [saved, setSaved] = useState(false);
    const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

    const set = (patch: Partial<Draft>) => {
        setSaved(false);
        setDraft((d) => ({ ...d, ...patch }));
    };

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        save.mutate(
            { id: draft.id, name: draft.name.trim(), description: draft.description.trim() || null, permissions: draft.permissions },
            {
                onSuccess: (r) => {
                    setSaved(true);
                    if (!draft.id) onSaved(r.id);
                },
            },
        );
    };

    return (
        <Card className="p-6">
            <form onSubmit={submit} className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="text-lg font-semibold text-foreground">{draft.id ? 'Edit role' : 'New role'}</h2>
                        <p className="text-sm text-muted-foreground">
                            {role ? `${role.users} user${role.users === 1 ? ' has' : 's have'} this role. Changes apply on their next click.` : 'Tick what people with this role may do.'}
                        </p>
                    </div>
                    {role && (
                        <div className="flex gap-2">
                            <Button type="button" variant="secondary" className="flex items-center gap-2 !py-2 text-sm" onClick={onDuplicate}><Copy size={15} /> Duplicate</Button>
                            <Button type="button" variant="ghost" className="flex items-center gap-2 !py-2 text-sm text-danger hover:bg-danger/10" onClick={() => setConfirmDelete(true)} disabled={role.isSystem}>
                                <Trash2 size={15} /> Delete
                            </Button>
                        </div>
                    )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField label="Role name" value={draft.name} onChange={(e) => set({ name: e.target.value })} required maxLength={60} placeholder="e.g. Site Supervisor" />
                    <TextField label="What this role is for (optional)" value={draft.description} onChange={(e) => set({ description: e.target.value })} maxLength={300} />
                </div>

                <PermissionGrid groups={groups} value={draft.permissions} onChange={(permissions) => set({ permissions })} />

                {save.error && <p role="alert" className="text-sm text-danger">{errorMessage(save.error)}</p>}
                <div className="sticky bottom-0 -mx-6 -mb-6 flex items-center justify-end gap-3 rounded-b-2xl border-t border-border bg-card px-6 py-4">
                    {saved && !dirty && <span role="status" className="mr-auto text-sm text-success">Saved.</span>}
                    {!saved && dirty && <span className="mr-auto text-sm text-muted-foreground">Unsaved changes</span>}
                    {onCancel && <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>}
                    {!onCancel && dirty && <Button type="button" variant="secondary" onClick={() => set(initial)}>Undo changes</Button>}
                    <Button type="submit" loading={save.isPending} disabled={!draft.name.trim() || (!dirty && !!draft.id)}>
                        {draft.id ? 'Save role' : 'Create role'}
                    </Button>
                </div>
            </form>

            {role && (
                <Modal isOpen={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${role.name}?`} maxWidth="sm">
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            {role.users ? `${role.users} user(s) still have this role. Give them another role in the Users tab first.` : 'This role is not used by anyone. It will be removed.'}
                        </p>
                        {remove.error && <p role="alert" className="text-sm text-danger">{errorMessage(remove.error)}</p>}
                        <div className="flex justify-end gap-3 border-t border-border pt-4">
                            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>Cancel</Button>
                            <Button variant="danger" loading={remove.isPending} disabled={role.users > 0} onClick={() => remove.mutate(role.id, { onSuccess: () => { setConfirmDelete(false); onDeleted?.(); } })}>
                                Delete role
                            </Button>
                        </div>
                    </div>
                </Modal>
            )}
        </Card>
    );
};

/** Permissions grouped by area. Each area has an "all" switch; each box explains itself. */
const PermissionGrid = ({ groups, value, onChange, readOnly }: { groups: PermissionGroup[]; value: Permission[]; onChange?: (next: Permission[]) => void; readOnly?: boolean }) => {
    const has = new Set(value);
    const toggle = (keys: Permission[], on: boolean) => {
        const next = new Set(value);
        for (const k of keys) {
            if (on) next.add(k);
            else next.delete(k);
        }
        onChange?.([...next]);
    };

    return (
        <div className="space-y-3">
            {groups.map((g) => {
                const keys = g.permissions.map((p) => p.key);
                const count = keys.filter((k) => has.has(k)).length;
                const all = count === keys.length;
                return (
                    <fieldset key={g.key} className="rounded-xl border border-border">
                        <legend className="sr-only">{g.label}</legend>
                        <div className="flex items-center justify-between gap-3 border-b border-border/60 px-4 py-2.5">
                            <span className="text-sm font-semibold text-foreground">
                                {g.label}
                                <span className="ml-2 text-xs font-normal text-muted-foreground">{count} of {keys.length}</span>
                            </span>
                            {!readOnly && (
                                <button type="button" onClick={() => toggle(keys, !all)} className="text-xs font-medium text-primary hover:underline">
                                    {all ? 'Clear all' : 'Select all'}
                                </button>
                            )}
                        </div>
                        <div className="grid gap-x-4 gap-y-1 p-2 sm:grid-cols-2 xl:grid-cols-3">
                            {g.permissions.map((p) => (
                                <label key={p.key} className={`flex items-start gap-3 rounded-lg px-2 py-2 ${readOnly ? '' : 'cursor-pointer hover:bg-muted/60'}`}>
                                    <input
                                        type="checkbox"
                                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                                        checked={has.has(p.key)}
                                        disabled={readOnly}
                                        onChange={(e) => toggle([p.key], e.target.checked)}
                                    />
                                    <span className="min-w-0">
                                        <span className="block text-sm font-medium text-foreground">{p.label}</span>
                                        <span className="block text-xs text-muted-foreground">{p.help}</span>
                                    </span>
                                </label>
                            ))}
                        </div>
                    </fieldset>
                );
            })}
        </div>
    );
};
