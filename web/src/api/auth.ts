import { api, applySession, type Session } from './client';

export async function login(identifier: string, password: string, rememberMe: boolean) {
    const session = await api.post<Session>('/auth/login', { identifier, password, rememberMe });
    applySession(session);
    return session;
}

export async function logout() {
    try {
        await api.post('/auth/logout');
    } finally {
        applySession(null);
    }
}

export async function changePassword(currentPassword: string, newPassword: string) {
    const session = await api.post<Session>('/auth/change-password', { currentPassword, newPassword });
    applySession(session);
    return session;
}

export type ResetContact = { email: string } | { phone: string };

export const requestPasswordReset = (contact: ResetContact) =>
    api.post<{ message: string }>('/auth/forgot-password', contact);

export const verifyResetOtp = (contact: ResetContact, otp: string) =>
    api.post<{ resetToken: string }>('/auth/verify-otp', { ...contact, otp });

export const resetPassword = (resetToken: string, newPassword: string) =>
    api.post<{ message: string }>('/auth/reset-password', { resetToken, newPassword });
