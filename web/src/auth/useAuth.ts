import { useContext } from 'react';
import { AuthContext, type Permission } from './AuthContext';
import type { AuthUser } from '../api/client';

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
    return ctx;
};

/** Staff land on the first of these their role can open. */
const STAFF_HOMES: [Permission, string][] = [
    ['dashboard:view', '/dashboard'],
    ['properties:read', '/properties'],
    ['customers:read', '/customers'],
    ['payments:write', '/payments/bulk'],
    ['expenses:read', '/expenses'],
    ['journal:read', '/vouchers'],
    ['accounts:read', '/accounts'],
    ['reports:portfolio', '/reports'],
    ['enquiries:manage', '/website'],
];

/** Where a user lands after signing in. */
export const homePath = (user: Pick<AuthUser, 'role' | 'permissions'> | null | undefined) => {
    if (!user) return '/login';
    if (user.role === 'CUSTOMER') return '/portal';
    return STAFF_HOMES.find(([p]) => user.permissions.includes(p))?.[1] ?? '/settings';
};
