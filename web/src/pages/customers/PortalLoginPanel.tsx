import { useState } from 'react';
import { Check, Copy, KeyRound } from 'lucide-react';
import { Button, TextField } from '../../components/ui';
import { useCreateLogin, useLogins, useResetLoginPassword, useUpdateLogin } from '../../api/portal';
import { errorMessage } from '../../api/client';
import { formatDate } from '../../utils/helper';

interface PortalLoginPanelProps {
    customer: { id: string; name: string; phone: string; email?: string | null };
    onDone: () => void;
}

/** A customer's portal login: create it, reset its password, or switch it off. */
export const PortalLoginPanel = ({ customer, onDone }: PortalLoginPanelProps) => {
    const { data: logins, isLoading, error } = useLogins({ personId: customer.id });
    const create = useCreateLogin();
    const reset = useResetLoginPassword();
    const update = useUpdateLogin();
    const [phone, setPhone] = useState(customer.phone ?? '');
    const [email, setEmail] = useState(customer.email ?? '');
    const [password, setPassword] = useState<string | null>(null);
    const login = logins?.[0];
    const busyError = create.error ?? reset.error ?? update.error;

    if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
    if (error) return <p className="text-sm text-danger">{errorMessage(error)}</p>;

    return (
        <div className="space-y-4">
            {password ? (
                <TemporaryPassword password={password} signInWith={login?.phone ?? login?.email ?? phone} />
            ) : login ? (
                <div className="space-y-3 text-sm">
                    <div className="rounded-lg bg-muted p-4">
                        <p className="text-foreground">
                            Signs in with <span className="font-medium">{login.phone ? `mobile ${login.phone}` : login.email}</span>
                        </p>
                        <p className="text-muted-foreground">
                            {login.isActive ? 'Active' : 'Switched off'}
                            {login.lastLoginAt ? ` · last signed in ${formatDate(login.lastLoginAt)}` : ' · has not signed in yet'}
                            {login.mustChangePassword ? ' · must set a new password at next sign-in' : ''}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            variant="secondary"
                            loading={reset.isPending}
                            onClick={() => reset.mutate(login.id, { onSuccess: (r) => setPassword(r.temporaryPassword) })}
                        >
                            <KeyRound size={16} className="mr-2" /> Reset password
                        </Button>
                        <Button
                            variant={login.isActive ? 'ghost' : 'secondary'}
                            className={login.isActive ? 'text-danger hover:bg-danger/10' : ''}
                            loading={update.isPending}
                            onClick={() => update.mutate({ id: login.id, isActive: !login.isActive })}
                        >
                            {login.isActive ? 'Switch off portal access' : 'Switch on portal access'}
                        </Button>
                    </div>
                </div>
            ) : (
                <form
                    className="space-y-4"
                    onSubmit={(e) => {
                        e.preventDefault();
                        create.mutate(
                            { name: customer.name, role: 'CUSTOMER', personId: customer.id, phone: phone.trim() || undefined, email: email.trim() || undefined },
                            { onSuccess: (r) => setPassword(r.temporaryPassword ?? null) },
                        );
                    }}
                >
                    <p className="text-sm text-muted-foreground">
                        {customer.name} has no portal login yet. They'll be able to see their plots, installment schedule, payments, receipts and dues.
                    </p>
                    <TextField label="Mobile number (signs in with this)" value={phone} onChange={(e) => setPhone(e.target.value)} />
                    <TextField label="Email (optional, also works for sign-in)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Button type="submit" loading={create.isPending} disabled={!phone.trim() && !email.trim()}>Create portal login</Button>
                </form>
            )}

            {busyError && <p role="alert" className="text-sm text-danger">{errorMessage(busyError)}</p>}

            <div className="flex justify-end border-t border-border pt-4">
                <Button variant="secondary" onClick={onDone}>Done</Button>
            </div>
        </div>
    );
};

/** Shown once: it isn't stored anywhere it can be read again. */
export const TemporaryPassword = ({ password, signInWith }: { password: string; signInWith: string }) => {
    const [copied, setCopied] = useState(false);
    return (
        <div className="space-y-3 rounded-lg border border-success/30 bg-success/10 p-4 text-sm">
            <p className="font-medium text-foreground">Temporary password (shown only once)</p>
            <div className="flex items-center gap-2">
                <code className="rounded bg-background px-3 py-2 font-mono text-lg tracking-wider text-foreground">{password}</code>
                <button
                    type="button"
                    onClick={() => { void navigator.clipboard?.writeText(password); setCopied(true); }}
                    className="rounded p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label="Copy password"
                >
                    {copied ? <Check size={18} className="text-success" /> : <Copy size={18} />}
                </button>
            </div>
            <p className="text-muted-foreground">
                Give it to them in person or by phone. They sign in with <span className="font-medium text-foreground">{signInWith}</span> and
                this password, then must choose their own.
            </p>
        </div>
    );
};
