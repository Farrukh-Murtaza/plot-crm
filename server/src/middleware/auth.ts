import type { RequestHandler } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { hasPermission, type Permission } from '../auth/permissions.js';

/**
 * Requires a valid access token. The user is re-read from the database on
 * every request, so deactivating a user or changing their role applies at once.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AppError(401, 'Not signed in');

    let userId: string;
    try {
        userId = (await verifyAccessToken(header.slice(7))).sub;
    } catch {
        throw new AppError(401, 'Session expired or invalid');
    }

    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, role: true, personId: true, isActive: true, mustChangePassword: true },
    });
    if (!user || !user.isActive) throw new AppError(401, 'Account is disabled');

    req.user = { id: user.id, name: user.name, role: user.role, personId: user.personId, mustChangePassword: user.mustChangePassword };
    next();
};

/** 403 unless the signed-in user's role has ALL the given permissions. Use after `authenticate`. */
export const requirePermission =
    (...permissions: Permission[]): RequestHandler =>
    (req, _res, next) => {
        const user = req.user;
        if (!user) throw new AppError(401, 'Not signed in');
        if (user.mustChangePassword) throw new AppError(403, 'You must change your password first');
        const missing = permissions.filter((p) => !hasPermission(user.role, p));
        if (missing.length) throw new AppError(403, 'You do not have access to this', { missing });
        next();
    };

/** The signed-in user (after `authenticate`). */
export function currentUser(req: Express.Request) {
    if (!req.user) throw new AppError(401, 'Not signed in');
    return req.user;
}
