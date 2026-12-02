import { useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { CheckCircle2, KeyRound } from 'lucide-react';
import { AuthLayout } from '../../components/AuthLayout';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { resetPassword } from '../../api/auth';
import { NewPasswordForm } from './NewPasswordForm';

/** Last step of forgot-password. The reset token comes from VerifyOTP via router state. */
export const ResetPassword = () => {
    const location = useLocation();
    const resetToken = (location.state as { resetToken?: string } | null)?.resetToken;
    const [done, setDone] = useState(false);

    // Opened directly, or after a page reload (state is gone): start over.
    if (!resetToken) return <Navigate to="/forgot-password" replace />;

    const handleSubmit = async (newPassword: string) => {
        await resetPassword(resetToken, newPassword);
        setDone(true);
    };

    return (
        <AuthLayout>
            <Card className="p-8">
                {done ? (
                    <div className="text-center">
                        <CheckCircle2 size={48} className="mx-auto mb-4 text-success" />
                        <h1 className="text-2xl font-bold text-foreground">Password updated</h1>
                        <p className="mt-2 text-sm text-muted-foreground">You can now sign in with your new password.</p>
                        <Link to="/login" replace>
                            <Button className="mt-6 w-full">Back to Sign In</Button>
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="mb-6 text-center">
                            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                                <KeyRound size={30} />
                            </div>
                            <h1 className="text-2xl font-bold text-foreground">Set a new password</h1>
                            <p className="mt-1 text-sm text-muted-foreground">This link works once, for 15 minutes.</p>
                        </div>
                        <NewPasswordForm submitLabel="Update Password" onSubmit={handleSubmit} />
                    </>
                )}
            </Card>
        </AuthLayout>
    );
};

export default ResetPassword;
