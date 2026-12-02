import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { PasswordField } from '../components/ui/PasswordField';
import { Building2, Mail } from 'lucide-react';
import { AuthLayout } from '../components/AuthLayout';
import { Card } from '../components/ui/Card';
import { errorMessage } from '../api/client';
import { FullPageSpinner } from '../auth/RequireAuth';
import { homePath, useAuth } from '../auth/useAuth';
import { useCompanyName } from '../api/website';

interface LoginFormData {
    /** Email (staff) or mobile number (customers). */
    email: string;
    password: string;
    rememberMe: boolean;
}

const Login: React.FC = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { status, user, signIn } = useAuth();
    const companyName = useCompanyName();
    const [formData, setFormData] = useState<LoginFormData>({
        email: '',
        password: '',
        rememberMe: false,
    });
    const [error, setError] = useState<string>('');
    const [loading, setLoading] = useState<boolean>(false);

    // Handle input changes
    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value,
        }));
    };

    const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const signedIn = await signIn(formData.email.trim(), formData.password, formData.rememberMe);
            if (signedIn.mustChangePassword) {
                navigate('/change-password', { replace: true });
                return;
            }
            const from = (location.state as { from?: string } | null)?.from;
            navigate(from && signedIn.role !== 'CUSTOMER' ? from : homePath(signedIn.role), { replace: true });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    };

    if (status === 'loading') return <FullPageSpinner />;
    // Already signed in (e.g. opened the login page in a new tab).
    if (user && !loading) {
        return <Navigate to={user.mustChangePassword ? '/change-password' : homePath(user.role)} replace />;
    }

    return (
        <AuthLayout>

            <Card className="p-8">

                {/* Header */}

                <div className="mb-8 text-center">

                    <div
                        className="
                            relative
                            mx-auto
                            mb-4
                            flex
                            h-20
                            w-20
                            items-center
                            justify-center
                            rounded-2xl
                            bg-primary
                            text-primary-foreground
                            shadow-lg
                        "
                    >
                        <Building2 size={38} />
                    </div>

                    <h1
                        className="
                            text-3xl
                            font-bold
                            tracking-tight
                            text-foreground
                        "
                    >
                        {companyName}
                    </h1>

                    <p
                        className="
                            mt-1
                            text-sm
                            font-medium
                            text-muted-foreground
                        "
                    >
                        Property Management System
                    </p>

                </div>
                {/* Error */}
                {error && (
                    <div
                        role="alert"
                        className="
                            mb-6
                            rounded-xl
                            border
                            border-danger/30
                            bg-danger/10
                            px-4
                            py-3
                            text-sm
                            text-danger
                        "
                    >
                        {error}
                    </div>
                )}


                <form
                    onSubmit={handleSubmit}
                    className="space-y-6"
                >

                    <TextField
                        id="email"
                        type="text"
                        name="email"
                        label="Email or Mobile Number"
                        value={formData.email}
                        onChange={handleChange}
                        placeholder="you@example.com or 0300-1234567"
                        required
                        autoComplete="username"
                        icon={Mail}
                    />


                    <PasswordField
                        id="password"
                        name="password"
                        label="Password"
                        autoComplete="current-password"
                        value={formData.password}
                        onChange={handleChange}
                        placeholder="••••••••"
                        required
                    />


                    <div
                        className="
                            flex
                            items-center
                            justify-between
                        "
                    >
                        <label
                            className="
                                flex
                                cursor-pointer
                                items-center
                                gap-2
                            "
                        >
                            <input
                                type="checkbox"
                                name="rememberMe"
                                checked={
                                    formData.rememberMe
                                }
                                onChange={handleChange}
                                className="
                                    h-4
                                    w-4
                                    rounded
                                    border-border
                                    accent-(--primary)
                                "
                            />

                            <span
                                className="
                                    text-sm
                                    text-muted-foreground
                                "
                            >
                                Remember me
                            </span>
                        </label>


                        <Link
                            to="/forgot-password"
                            className=" text-sm font-medium text-primary
                             transition-colors hover:text-primary-hover"
                        >
                            Forgot password?
                        </Link>
                    </div>


                    <Button
                        type="submit"
                        loading={loading}
                        className="w-full py-3.5"
                    >
                        {loading
                            ? "Signing in..."
                            : "Sign In"}
                    </Button>

                </form>



            </Card>

        </AuthLayout>
    );
};

export default Login;