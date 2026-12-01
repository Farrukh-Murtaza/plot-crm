import { useContext } from 'react';
import { AuthContext } from './AuthContext';

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
    return ctx;
};

/** Where a user lands after signing in. */
export const homePath = (role: string | undefined) => (role === 'CUSTOMER' ? '/portal' : '/dashboard');
