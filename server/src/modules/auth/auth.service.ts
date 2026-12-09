import type { OtpChannel, Role, User } from '../../generated/prisma/client.js';
import { prisma, type Tx } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { AppError, badRequest } from '../../lib/errors.js';
import { DUMMY_PASSWORD_HASH, hashPassword, randomOtp, randomToken, safeEqualHex, sha256, verifyPassword } from '../../lib/crypto.js';
import { normalizePhone } from '../../lib/phone.js';
import { signAccessToken } from '../../auth/tokens.js';
import { ADMIN_ROLE, permissionsOf } from '../../auth/permissions.js';
import { sendOtp } from './otpSender.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TOKEN_MINUTES = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

export interface ClientInfo {
    userAgent?: string;
    ip?: string;
}

/** Email (contains "@") or mobile number. */
export function findUserByIdentifier(identifier: string) {
    const value = identifier.trim();
    return value.includes('@')
        ? prisma.user.findUnique({ where: { email: value.toLowerCase() }, include: { role: true } })
        : prisma.user.findUnique({ where: { phone: normalizePhone(value) }, include: { role: true } });
}

type UserWithRole = User & { role: Role };

/** What the web app gets about the signed-in user. `role` is STAFF or CUSTOMER; `roleName` is the role's own name. */
export function publicUser(user: Pick<UserWithRole, 'id' | 'name' | 'email' | 'phone' | 'personId' | 'mustChangePassword' | 'role'>) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role.kind,
        roleId: user.role.id,
        roleName: user.role.name,
        isAdmin: user.role.key === ADMIN_ROLE,
        personId: user.personId,
        mustChangePassword: user.mustChangePassword,
        permissions: permissionsOf(user.role),
    };
}

/* --------------------------------- sessions -------------------------------- */

async function issueSession(user: UserWithRole, opts: { rememberMe: boolean; client: ClientInfo; expiresAt?: Date }, db: Tx | typeof prisma = prisma) {
    const refreshToken = randomToken();
    const expiresAt = opts.expiresAt ?? new Date(Date.now() + (opts.rememberMe ? env.REFRESH_TOKEN_TTL_DAYS : 1) * DAY_MS);
    const record = await db.refreshToken.create({
        data: {
            userId: user.id,
            tokenHash: sha256(refreshToken),
            expiresAt,
            userAgent: opts.client.userAgent?.slice(0, 300),
            ip: opts.client.ip,
        },
    });
    const access = await signAccessToken({ sub: user.id });
    return {
        accessToken: access.token,
        expiresIn: access.expiresIn,
        refreshToken,
        refreshExpiresAt: expiresAt,
        refreshTokenId: record.id,
        user: publicUser(user),
    };
}

export async function login(input: { identifier: string; password: string; rememberMe: boolean }, client: ClientInfo) {
    const invalid = new AppError(401, 'Invalid email/phone or password');
    const user = await findUserByIdentifier(input.identifier);

    if (!user) {
        await verifyPassword(input.password, DUMMY_PASSWORD_HASH); // same timing as a real check
        throw invalid;
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
        const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
        throw new AppError(429, `Too many failed attempts. Try again in ${mins} minute(s) or reset your password.`);
    }

    if (!(await verifyPassword(input.password, user.passwordHash))) {
        const attempts = user.failedLoginAttempts + 1;
        const lock = attempts >= MAX_FAILED_LOGINS;
        await prisma.user.update({
            where: { id: user.id },
            data: { failedLoginAttempts: lock ? 0 : attempts, lockedUntil: lock ? minutesFromNow(LOCK_MINUTES) : null },
        });
        throw invalid;
    }
    if (!user.isActive) throw new AppError(403, 'This account is disabled. Contact the office.');

    const updated = await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
        include: { role: true },
    });
    return issueSession(updated, { rememberMe: input.rememberMe, client });
}

/**
 * Exchanges a refresh token for a new pair (rotation). Presenting an already
 * rotated token means it was stolen or replayed: every session of that user is revoked.
 */
export async function refreshSession(refreshToken: string, client: ClientInfo) {
    const expired = new AppError(401, 'Session expired, please sign in again');
    const record = await prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) }, include: { user: { include: { role: true } } } });
    if (!record) throw expired;

    if (record.revokedAt) {
        await revokeAllSessions(record.userId);
        throw expired;
    }
    if (record.expiresAt <= new Date() || !record.user.isActive) throw expired;

    // All or nothing: if anything fails, the old token stays valid, so the browser can
    // safely retry instead of having its retry treated as a stolen token.
    return prisma.$transaction(async (tx) => {
        // Only one concurrent request may rotate a given token.
        const { count } = await tx.refreshToken.updateMany({
            where: { id: record.id, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        if (count === 0) throw expired;

        const session = await issueSession(record.user, { rememberMe: true, client, expiresAt: record.expiresAt }, tx);
        await tx.refreshToken.update({ where: { id: record.id }, data: { replacedBy: session.refreshTokenId } });
        return session;
    });
}

export async function logout(refreshToken: string | undefined) {
    if (!refreshToken) return;
    await prisma.refreshToken.updateMany({
        where: { tokenHash: sha256(refreshToken), revokedAt: null },
        data: { revokedAt: new Date() },
    });
}

export async function revokeAllSessions(userId: string) {
    await prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export async function changePassword(userId: string, current: string, next: string, client: ClientInfo) {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(current, user.passwordHash))) throw badRequest('Current password is incorrect');
    if (current === next) throw badRequest('New password must be different from the current one');

    const updated = await prisma.user.update({
        where: { id: userId },
        data: { passwordHash: await hashPassword(next), mustChangePassword: false },
        include: { role: true },
    });
    await revokeAllSessions(userId); // sign out every other device
    return issueSession(updated, { rememberMe: false, client });
}

/* ----------------------------- forgot password ----------------------------- */

/** Always succeeds from the caller's view, so it can't be used to discover accounts. */
export async function requestPasswordReset(identifier: string) {
    const user = await findUserByIdentifier(identifier);
    if (!user || !user.isActive) return;

    const channel: OtpChannel = identifier.includes('@') ? 'email' : 'whatsapp';
    const destination = channel === 'email' ? user.email : user.phone;
    if (!destination) return;

    const code = randomOtp();
    await prisma.$transaction([
        // Only the newest code is valid.
        prisma.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
        prisma.passwordReset.create({
            data: { userId: user.id, channel, otpHash: sha256(code), expiresAt: minutesFromNow(OTP_MINUTES) },
        }),
    ]);
    await sendOtp(channel, destination, code);
}

/** Checks the OTP and returns a one-time reset token (valid 15 min). */
export async function verifyResetOtp(identifier: string, code: string) {
    const invalid = badRequest('Invalid or expired code');
    const user = await findUserByIdentifier(identifier);
    if (!user) throw invalid;

    const reset = await prisma.passwordReset.findFirst({
        where: { userId: user.id, usedAt: null, verifiedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
    });
    if (!reset || reset.attempts >= OTP_MAX_ATTEMPTS) throw invalid;

    if (!safeEqualHex(sha256(code), reset.otpHash)) {
        const attempts = reset.attempts + 1;
        await prisma.passwordReset.update({
            where: { id: reset.id },
            data: { attempts, usedAt: attempts >= OTP_MAX_ATTEMPTS ? new Date() : null },
        });
        throw invalid;
    }

    const resetToken = randomToken();
    await prisma.passwordReset.update({
        where: { id: reset.id },
        data: { verifiedAt: new Date(), resetTokenHash: sha256(resetToken), expiresAt: minutesFromNow(RESET_TOKEN_MINUTES) },
    });
    return { resetToken, expiresInMinutes: RESET_TOKEN_MINUTES };
}

export async function resetPassword(resetToken: string, newPassword: string) {
    const reset = await prisma.passwordReset.findUnique({ where: { resetTokenHash: sha256(resetToken) } });
    if (!reset || !reset.verifiedAt || reset.usedAt || reset.expiresAt <= new Date()) {
        throw badRequest('This reset link has expired. Request a new code.');
    }
    // Mark used first: a token can only ever be redeemed once.
    const { count } = await prisma.passwordReset.updateMany({ where: { id: reset.id, usedAt: null }, data: { usedAt: new Date() } });
    if (count === 0) throw badRequest('This reset link has expired. Request a new code.');

    await prisma.user.update({
        where: { id: reset.userId },
        data: { passwordHash: await hashPassword(newPassword), mustChangePassword: false, failedLoginAttempts: 0, lockedUntil: null },
    });
    await revokeAllSessions(reset.userId);
}
