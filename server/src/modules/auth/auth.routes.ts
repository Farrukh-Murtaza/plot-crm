import { Router, type CookieOptions, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { env, isProduction } from '../../config/env.js';
import { authenticate, currentUser } from '../../middleware/auth.js';
import { passwordSchema } from './passwordPolicy.js';
import {
    changePassword, login, logout, publicUser, refreshSession,
    requestPasswordReset, resetPassword, verifyResetOtp, type ClientInfo,
} from './auth.service.js';

const REFRESH_COOKIE = 'plotcrm_rt';

/** httpOnly: JavaScript can't read it. Path-scoped so it's only sent to /api/auth. */
const cookieBase: CookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    path: '/api/auth',
};

function setRefreshCookie(res: Response, token: string, expiresAt: Date) {
    res.cookie(REFRESH_COOKIE, token, { ...cookieBase, expires: expiresAt });
}

const client = (req: Request): ClientInfo => ({ userAgent: req.get('user-agent'), ip: req.ip });

/** AUTH_RATE_LIMIT (default 10) attempts / 15 min per IP on login and password-reset endpoints. */
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.AUTH_RATE_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts, please try again later' },
});

/**
 * Login: only failed attempts count. Brute-forcing is still capped, but staff
 * signing in all day from one office IP never lock each other out.
 * (Password-reset routes keep counting every request, so codes can't be spammed.)
 */
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.AUTH_RATE_LIMIT,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.' },
});

const identifier = z.string().trim().min(3).max(254);

const LoginBody = z.object({
    /** Email or mobile number. `email` is accepted too, matching the current login form. */
    identifier: identifier.optional(),
    email: identifier.optional(),
    password: z.string().min(1).max(128),
    rememberMe: z.boolean().default(false),
}).refine((b) => b.identifier ?? b.email, { message: 'Email or phone is required', path: ['identifier'] });

const ForgotBody = z.object({
    email: z.email().optional(),
    phone: z.string().trim().min(7).optional(),
}).refine((b) => b.email ?? b.phone, { message: 'Email or WhatsApp number is required' });

const VerifyBody = z.object({
    email: z.email().optional(),
    phone: z.string().trim().min(7).optional(),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
}).refine((b) => b.email ?? b.phone, { message: 'Email or WhatsApp number is required' });

export const authRouter = Router();

authRouter.post('/login', loginLimiter, async (req, res) => {
    const body = LoginBody.parse(req.body);
    const session = await login(
        { identifier: (body.identifier ?? body.email)!, password: body.password, rememberMe: body.rememberMe },
        client(req),
    );
    setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
    res.json({ accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user });
});

/** Call on app load and shortly before the access token expires. Uses the httpOnly cookie. */
authRouter.post('/refresh', async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!token) {
        res.status(401).json({ error: 'Not signed in' });
        return;
    }
    try {
        const session = await refreshSession(token, client(req));
        setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
        res.json({ accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user });
    } catch (err) {
        res.clearCookie(REFRESH_COOKIE, cookieBase);
        throw err;
    }
});

authRouter.post('/logout', async (req, res) => {
    await logout(req.cookies?.[REFRESH_COOKIE] as string | undefined);
    res.clearCookie(REFRESH_COOKIE, cookieBase);
    res.status(204).end();
});

authRouter.get('/me', authenticate, async (req, res) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: currentUser(req).id }, include: { role: true } });
    res.json(publicUser(user));
});

authRouter.post('/change-password', authenticate, async (req, res) => {
    const body = z.object({ currentPassword: z.string().min(1), newPassword: passwordSchema }).parse(req.body);
    const session = await changePassword(currentUser(req).id, body.currentPassword, body.newPassword, client(req));
    setRefreshCookie(res, session.refreshToken, session.refreshExpiresAt);
    res.json({ accessToken: session.accessToken, expiresIn: session.expiresIn, user: session.user });
});

/* Forgot password: request code → verify code → set new password. */

authRouter.post('/forgot-password', authLimiter, async (req, res) => {
    const body = ForgotBody.parse(req.body);
    await requestPasswordReset((body.email ?? body.phone)!);
    res.json({ message: 'If an account exists for these details, a 6-digit code has been sent.' });
});

authRouter.post('/verify-otp', authLimiter, async (req, res) => {
    const body = VerifyBody.parse(req.body);
    res.json(await verifyResetOtp((body.email ?? body.phone)!, body.otp));
});

authRouter.post('/reset-password', authLimiter, async (req, res) => {
    const body = z.object({ resetToken: z.string().min(20), newPassword: passwordSchema }).parse(req.body);
    await resetPassword(body.resetToken, body.newPassword);
    res.json({ message: 'Password updated. Please sign in.' });
});
