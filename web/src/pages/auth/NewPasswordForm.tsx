import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { PasswordField } from '../../components/ui/PasswordField';
import { errorMessage } from '../../api/client';

/** Same rule as server/src/modules/auth/passwordPolicy.ts, checked here for instant feedback. */
const passwordProblem = (password: string): string | null => {
    if (password.length < 8) return 'Password must be at least 8 characters';
    if (!/[A-Za-z]/.test(password)) return 'Password must contain a letter';
    if (!/\d/.test(password)) return 'Password must contain a number';
    return null;
};

interface NewPasswordFormProps {
    /** Ask for the current password too (change-password, not reset). */
    askCurrent?: boolean;
    submitLabel: string;
    onSubmit: (newPassword: string, currentPassword: string) => Promise<void>;
}

export const NewPasswordForm = ({ askCurrent = false, submitLabel, onSubmit }: NewPasswordFormProps) => {
    const [current, setCurrent] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const problem = passwordProblem(password) ?? (password !== confirm ? 'The two passwords do not match' : null);
        if (problem) {
            setError(problem);
            return;
        }
        setError('');
        setLoading(true);
        try {
            await onSubmit(password, current);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
                <div role="alert" className="rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger whitespace-pre-line">
                    {error}
                </div>
            )}
            {askCurrent && (
                <PasswordField
                    id="currentPassword"
                    label="Current Password"
                    autoComplete="current-password"
                    value={current}
                    onChange={(e) => setCurrent(e.target.value)}
                    required
                />
            )}
            <PasswordField
                id="newPassword"
                label="New Password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
            />
            <PasswordField
                id="confirmPassword"
                label="Confirm New Password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
            />
            <p className="text-xs text-muted-foreground">At least 8 characters, with a letter and a number.</p>
            <Button type="submit" loading={loading} className="w-full py-3.5">
                {submitLabel}
            </Button>
        </form>
    );
};
