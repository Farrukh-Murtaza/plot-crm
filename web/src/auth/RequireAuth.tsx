import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import type { Permission } from './AuthContext';
import { homePath, useAuth } from './useAuth';

export const FullPageSpinner = () => (
    <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="animate-spin text-primary" size={32} />
    </div>
);

const Forbidden = () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-center">
        <ShieldAlert size={40} className="text-danger" />
        <h1 className="text-xl font-semibold text-foreground">You don't have access to this page</h1>
        <p className="text-sm text-muted-foreground">Ask an administrator if you need it.</p>
    </div>
);

interface RequireAuthProps {
    children: ReactNode;
    /** The page needs this permission. Omit for "any signed-in user". */
    permission?: Permission;
    /** Or: the page needs at least one of these. */
    anyOf?: Permission[];
}

/**
 * Guards a route. This is only for a sensible UI: the server checks the same
 * permission on every request, so hiding a page is never the security boundary.
 */
export const RequireAuth = ({ children, permission, anyOf }: RequireAuthProps) => {
    const { status, user, can } = useAuth();
    const location = useLocation();

    if (status === 'loading') return <FullPageSpinner />;
    if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
    if ((permission && !can(permission)) || (anyOf && !anyOf.some(can))) {
        // A customer who follows a staff link goes to their portal instead of a dead end.
        return user.role === 'CUSTOMER' ? <Navigate to={homePath(user)} replace /> : <Forbidden />;
    }
    return children;
};
