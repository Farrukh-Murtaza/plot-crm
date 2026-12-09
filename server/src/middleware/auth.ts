import type { RequestHandler } from 'express';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../auth/tokens.js';
import { ADMIN_ROLE, permissionsOf, type Permission } from '../auth/permissions.js';

/**
 * Requires a valid access token. The user is re-read from the database on
 * every request with its role, so deactivating a user or changing a role's
 * permissions applies on their next click.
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
        select: { id: true, name: true, personId: true, isActive: true, mustChangePassword: true, role: { select: { id: true, key: true, name: true, kind: true, permissions: true } } },
    });
    if (!user || !user.isActive) throw new AppError(401, 'Account is disabled');

    req.user = {
        id: user.id,
        name: user.name,
        kind: user.role.kind,
        isAdmin: user.role.key === ADMIN_ROLE,
        roleId: user.role.id,
        roleName: user.role.name,
        permissions: permissionsOf(user.role),
        personId: user.personId,
        mustChangePassword: user.mustChangePassword,
    };
    next();
};

/** 403 unless the signed-in user's role has ALL the given permissions. Use after `authenticate`. */
export const requirePermission =
    (...permissions: Permission[]): RequestHandler =>
    (req, _res, next) => {
        const user = req.user;
        if (!user) throw new AppError(401, 'Not signed in');
        if (user.mustChangePassword) throw new AppError(403, 'You must change your password first');
        const missing = permissions.filter((p) => !user.permissions.includes(p));
        if (missing.length) throw new AppError(403, 'You do not have access to this', { missing });
        next();
    };

/** True if the signed-in user may do this. */
export const can = (req: Express.Request, permission: Permission) => !!req.user?.permissions.includes(permission);

/** 403 unless the user has AT LEAST ONE of the given permissions. Use after `authenticate`. */
export const requireAnyPermission =
    (...permissions: Permission[]): RequestHandler =>
    (req, _res, next) => {
        const user = req.user;
        if (!user) throw new AppError(401, 'Not signed in');
        if (user.mustChangePassword) throw new AppError(403, 'You must change your password first');
        if (!permissions.some((p) => user.permissions.includes(p))) throw new AppError(403, 'You do not have access to this', { missing: permissions });
        next();
    };

/** The signed-in user (after `authenticate`). */
export function currentUser(req: Express.Request) {
    if (!req.user) throw new AppError(401, 'Not signed in');
    return req.user;
}
