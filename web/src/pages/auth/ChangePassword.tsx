import { Navigate, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { AuthLayout } from '../../components/AuthLayout';
import { Card } from '../../components/ui/Card';
import { changePassword } from '../../api/auth';
import { FullPageSpinner } from '../../auth/RequireAuth';
import { homePath, useAuth } from '../../auth/useAuth';
import { NewPasswordForm } from './NewPasswordForm';

/** Required on first sign-in (temporary password); also reachable from the sidebar. */
export const ChangePassword = () => {
    const navigate = useNavigate();
    const { status, user, signOut } = useAuth();

    if (status === 'loading') return <FullPageSpinner />;
    if (!user) return <Navigate to="/login" replace />;

    const handleSubmit = async (newPassword: string, currentPassword: string) => {
        const session = await changePassword(currentPassword, newPassword);
        navigate(homePath(session.user.role), { replace: true });
    };

    return (
        <AuthLayout>
            <Card className="p-8">
                <div className="mb-6 text-center">
                    <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                        <KeyRound size={30} />
                    </div>
                    <h1 className="text-2xl font-bold text-foreground">Change your password</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {user.mustChangePassword
                            ? 'You signed in with a temporary password. Choose your own to continue.'
                            : `Signed in as ${user.email ?? user.phone ?? user.name}`}
                    </p>
                </div>

                <NewPasswordForm askCurrent submitLabel="Save Password" onSubmit={handleSubmit} />

                <button
                    type="button"
                    onClick={() => (user.mustChangePassword ? void signOut() : navigate(-1))}
                    className="mt-4 w-full text-center text-sm text-muted-foreground hover:text-foreground"
                >
                    {user.mustChangePassword ? 'Sign out' : 'Cancel'}
                </button>
            </Card>
        </AuthLayout>
    );
};

export default ChangePassword;
