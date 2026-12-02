import { createContext } from 'react';
import type { AuthUser } from '../api/client';

/** Mirrors server/src/auth/permissions.ts. */
export type Permission =
    | 'users:manage'
    | 'settings:manage'
    | 'customers:read'
    | 'customers:write'
    | 'properties:read'
    | 'properties:write'
    | 'sales:write'
    | 'payments:read'
    | 'payments:write'
    | 'accounts:read'
    | 'accounts:write'
    | 'journal:read'
    | 'journal:write'
    | 'periods:manage'
    | 'projects:write'
    | 'expenses:write'
    | 'billing:write'
    | 'website:manage'
    | 'enquiries:manage'
    | 'reports:read'
    | 'portal:self';

export interface AuthState {
    /** 'loading' only while the app checks the refresh cookie on start-up. */
    status: 'loading' | 'signedOut' | 'signedIn';
    user: AuthUser | null;
    can: (permission: Permission) => boolean;
    signIn: (identifier: string, password: string, rememberMe: boolean) => Promise<AuthUser>;
    signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);
