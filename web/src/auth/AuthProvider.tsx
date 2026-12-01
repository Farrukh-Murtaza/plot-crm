import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { refreshSession, setSessionListener, type AuthUser } from '../api/client';
import * as authApi from '../api/auth';
import { loadSettings } from '../data/settings';
import { AuthContext, type AuthState, type Permission } from './AuthContext';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const queryClient = useQueryClient();
    const [status, setStatus] = useState<AuthState['status']>('loading');
    const [user, setUser] = useState<AuthUser | null>(null);

    useEffect(() => {
        // Every new session (login, refresh, password change) or sign-out flows through here.
        setSessionListener((session) => {
            setUser(session?.user ?? null);
            setStatus(session ? 'signedIn' : 'signedOut');
            // Cached data belongs to the previous user.
            if (!session) queryClient.clear();
        });
        // On start-up, the refresh cookie tells us whether the user is still signed in.
        void refreshSession();
        return () => setSessionListener(() => {});
    }, [queryClient]);

    const can = useCallback((permission: Permission) => !!user?.permissions.includes(permission), [user]);

    // Company details and booking defaults come from the server once per signed-in user.
    const canReadSettings = !!user?.permissions.some((p) => p === 'properties:read' || p === 'portal:self');
    useEffect(() => {
        if (canReadSettings) loadSettings().catch(() => { /* keep this browser's copy */ });
    }, [user?.id, canReadSettings]);

    const signIn = useCallback(async (identifier: string, password: string, rememberMe: boolean) => {
        queryClient.clear();
        return (await authApi.login(identifier, password, rememberMe)).user;
    }, [queryClient]);

    const signOut = useCallback(() => authApi.logout(), []);

    const value = useMemo<AuthState>(() => ({ status, user, can, signIn, signOut }), [status, user, can, signIn, signOut]);
    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
