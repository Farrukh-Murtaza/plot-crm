import { useState } from 'react';
import { KeyRound, Plus, UserCog } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import { useCreateLogin, useLogins, useResetLoginPassword, useUpdateLogin, type Login } from '../../api/portal';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { formatDate } from '../../utils/helper';
import { TemporaryPassword } from '../customers/PortalLoginPanel';

const ROLE_LABEL = { ADMIN: 'Admin', ACCOUNTANT: 'Accountant', CUSTOMER: 'Customer' } as const;
const ROLE_HELP = {
    ADMIN: 'Everything, including settings, logins and closing periods.',
    ACCOUNTANT: 'Payments, expenses, vouchers, monthly dues and reports. Read-only on customers and plots.',
};

type Tab = 'staff' | 'customers';

/** Sign-in accounts: staff, and customers' portal logins. */
export const Users = () => {
    const { user: me } = useAuth();
    const [tab, setTab] = useState<Tab>('staff');
    const { data: logins = [], isLoading, error } = useLogins();
    const [adding, setAdding] = useState(false);
    const [target, setTarget] = useState<Login | null>(null);
    const shown = logins.filter((l) => (tab === 'staff' ? l.role !== 'CUSTOMER' : l.role === 'CUSTOMER'));

    return (
        <DashboardLayout title="Users" icon={UserCog}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div role="tablist" className="flex gap-1 border-b border-border">
                    {(['staff', 'customers'] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            role="tab"
                            aria-selected={tab === t}
                            onClick={() => setTab(t)}
                            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === t ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                        >
                            {t === 'staff' ? 'Staff' : 'Customer portal'}
                        </button>
                    ))}
                </div>
                {tab === 'staff' ? (
                    <Button className="flex items-center gap-2" onClick={() => setAdding(true)}><Plus size={18} /> Add Staff Login</Button>
                ) : (
                    <p className="text-sm text-muted-foreground">Create customer logins from the Customers page (key button).</p>
                )}
            </div>

            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-4 py-3 text-left">Name</th>
                                <th className="px-4 py-3 text-left">Signs in with</th>
                                <th className="px-4 py-3 text-left">Role</th>
                                <th className="px-4 py-3 text-left">Last sign-in</th>
                                <th className="px-4 py-3 text-left">Status</th>
                                <th className="px-4 py-3" />
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {shown.map((l) => (
                                <tr key={l.id} className={`border-b border-border/50 ${l.isActive ? '' : 'opacity-60'}`}>
                                    <td className="px-4 py-2 font-medium text-foreground">{l.name}{l.id === me?.id && <span className="ml-2 text-xs text-muted-foreground">(you)</span>}</td>
                                    <td className="px-4 py-2 text-muted-foreground">{[l.email, l.phone].filter(Boolean).join(' · ')}</td>
                                    <td className="px-4 py-2">{ROLE_LABEL[l.role]}</td>
                                    <td className="px-4 py-2 text-muted-foreground">{l.lastLoginAt ? formatDate(l.lastLoginAt) : 'Never'}</td>
                                    <td className="px-4 py-2">
                                        {!l.isActive ? <span className="text-danger">Switched off</span>
                                            : l.lockedUntil && new Date(l.lockedUntil) > new Date() ? <span className="text-warning">Locked (too many wrong passwords)</span>
                                            : l.mustChangePassword ? <span className="text-muted-foreground">Must set a new password</span>
                                            : <span className="text-success">Active</span>}
                                    </td>
                                    <td className="px-4 py-2 text-right">
                                        <Button variant="secondary" onClick={() => setTarget(l)}>Manage</Button>
                                    </td>
                                </tr>
                            ))}
                            {!isLoading && shown.length === 0 && (
                                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">{tab === 'staff' ? 'No staff logins.' : 'No customer has a portal login yet.'}</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            <Modal isOpen={adding} onClose={() => setAdding(false)} title="Add Staff Login" maxWidth="md">
                {adding && <AddStaffForm onDone={() => setAdding(false)} />}
            </Modal>
            <Modal isOpen={!!target} onClose={() => setTarget(null)} title={target ? `Manage ${target.name}` : ''} maxWidth="md">
                {target && <ManageLogin key={target.id} login={logins.find((l) => l.id === target.id) ?? target} isMe={target.id === me?.id} onDone={() => setTarget(null)} />}
            </Modal>
        </DashboardLayout>
    );
};

const AddStaffForm = ({ onDone }: { onDone: () => void }) => {
    const create = useCreateLogin();
    const [form, setForm] = useState({ name: '', email: '', phone: '', role: 'ACCOUNTANT' as 'ADMIN' | 'ACCOUNTANT' });
    const [created, setCreated] = useState<{ password: string; signInWith: string } | null>(null);

    if (created) {
        return (
            <div className="space-y-4">
                <TemporaryPassword password={created.password} signInWith={created.signInWith} />
                <div className="flex justify-end border-t border-border pt-4"><Button onClick={onDone}>Done</Button></div>
            </div>
        );
    }

    return (
        <form
            className="space-y-4"
            onSubmit={(e) => {
                e.preventDefault();
                create.mutate(
                    { name: form.name.trim(), email: form.email.trim() || undefined, phone: form.phone.trim() || undefined, role: form.role },
                    { onSuccess: (r) => setCreated({ password: r.temporaryPassword ?? '', signInWith: r.email ?? r.phone ?? '' }) },
                );
            }}
        >
            <TextField label="Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <TextField label="Email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
            <TextField label="Mobile (optional)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
            <Select
                label="Role"
                value={form.role}
                onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as 'ADMIN' | 'ACCOUNTANT' }))}
                options={[{ value: 'ACCOUNTANT', label: 'Accountant' }, { value: 'ADMIN', label: 'Admin' }]}
                placeholder=""
            />
            <p className="-mt-2 text-xs text-muted-foreground">{ROLE_HELP[form.role]}</p>
            {create.error && <p role="alert" className="text-sm text-danger">{errorMessage(create.error)}</p>}
            <div className="flex gap-3 border-t border-border pt-4">
                <Button type="button" variant="secondary" className="flex-1" onClick={onDone}>Cancel</Button>
                <Button type="submit" className="flex-1" loading={create.isPending} disabled={!form.email.trim() && !form.phone.trim()}>Create Login</Button>
            </div>
        </form>
    );
};

const ManageLogin = ({ login, isMe, onDone }: { login: Login; isMe: boolean; onDone: () => void }) => {
    const reset = useResetLoginPassword();
    const update = useUpdateLogin();
    const [password, setPassword] = useState<string | null>(null);
    const err = reset.error ?? update.error;

    return (
        <div className="space-y-4">
            {password && <TemporaryPassword password={password} signInWith={login.email ?? login.phone ?? ''} />}
            {login.role !== 'CUSTOMER' && !isMe && (
                <Select
                    label="Role"
                    value={login.role}
                    onChange={(e) => update.mutate({ id: login.id, role: e.target.value as 'ADMIN' | 'ACCOUNTANT' })}
                    options={[{ value: 'ACCOUNTANT', label: 'Accountant' }, { value: 'ADMIN', label: 'Admin' }]}
                    placeholder=""
                />
            )}
            <div className="flex flex-wrap gap-2">
                {!isMe && (
                    <Button variant="secondary" loading={reset.isPending} onClick={() => reset.mutate(login.id, { onSuccess: (r) => setPassword(r.temporaryPassword) })}>
                        <KeyRound size={16} className="mr-2" /> Reset password
                    </Button>
                )}
                {!isMe && (
                    <Button
                        variant={login.isActive ? 'ghost' : 'secondary'}
                        className={login.isActive ? 'text-danger hover:bg-danger/10' : ''}
                        loading={update.isPending && update.variables?.isActive !== undefined}
                        onClick={() => update.mutate({ id: login.id, isActive: !login.isActive })}
                    >
                        {login.isActive ? 'Switch off' : 'Switch on'}
                    </Button>
                )}
            </div>
            {isMe && <p className="text-sm text-muted-foreground">To change your own password, use Change Password in the menu.</p>}
            <p className="text-xs text-muted-foreground">Resetting or switching off signs them out on every device.</p>
            {err && <p role="alert" className="text-sm text-danger">{errorMessage(err)}</p>}
            <div className="flex justify-end border-t border-border pt-4"><Button variant="secondary" onClick={onDone}>Done</Button></div>
        </div>
    );
};

export default Users;
