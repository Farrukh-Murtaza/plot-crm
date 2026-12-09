import { createContext } from 'react';
import type { AuthUser } from '../api/client';

/** Mirrors server/src/auth/permissions.ts. Roles (Settings → Roles & permissions) are made of these. */
export type Permission =
    | 'dashboard:view'
    | 'dashboard:money'
    | 'customers:read'
    | 'customers:write'
    | 'customers:merge'
    | 'customers:delete'
    | 'properties:read'
    | 'properties:write'
    | 'sales:write'
    | 'sales:cancel'
    | 'payments:read'
    | 'payments:write'
    | 'payments:edit'
    | 'payments:void'
    | 'expenses:read'
    | 'expenses:write'
    | 'expenses:edit'
    | 'expenses:void'
    | 'vendors:manage'
    | 'journal:read'
    | 'journal:write'
    | 'journal:edit'
    | 'journal:reverse'
    | 'journal:check'
    | 'accounts:read'
    | 'accounts:write'
    | 'periods:manage'
    | 'billing:write'
    | 'projects:write'
    | 'reports:portfolio'
    | 'reports:trial-balance'
    | 'reports:income-statement'
    | 'reports:balance-sheet'
    | 'reports:export'
    | 'website:manage'
    | 'enquiries:manage'
    | 'users:manage'
    | 'roles:manage'
    | 'settings:manage'
    | 'audit:read'
    | 'portal:self';

/** The Statements page shows a tab for each of these the user has. */
export const STATEMENT_PERMISSIONS: Permission[] = ['reports:trial-balance', 'reports:income-statement', 'reports:balance-sheet'];

export interface AuthState {
    /** 'loading' only while the app checks the refresh cookie on start-up. */
    status: 'loading' | 'signedOut' | 'signedIn';
    user: AuthUser | null;
    can: (permission: Permission) => boolean;
    signIn: (identifier: string, password: string, rememberMe: boolean) => Promise<AuthUser>;
    signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);
