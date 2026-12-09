import { Router } from 'express';
import { idParam } from '../../lib/params.js';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { hashPassword, randomToken } from '../../lib/crypto.js';
import { normalizePhone } from '../../lib/phone.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { authenticate, currentUser, requirePermission } from '../../middleware/auth.js';
import { passwordSchema } from '../auth/passwordPolicy.js';
import { publicUser, revokeAllSessions } from '../auth/auth.service.js';
import { ADMIN_ROLE, CUSTOMER_ROLE } from '../../auth/permissions.js';

const userSelect = {
    id: true, name: true, email: true, phone: true, personId: true, isActive: true,
    mustChangePassword: true, lockedUntil: true, lastLoginAt: true, createdAt: true,
    role: { select: { id: true, key: true, name: true, kind: true } },
} as const;

type Row = { role: { id: string; key: string | null; name: string; kind: 'STAFF' | 'CUSTOMER' } } & Record<string, unknown>;
/** `role` stays STAFF / CUSTOMER for the web app; the role itself is roleId + roleName. */
const out = <T extends Row>({ role, ...u }: T) => ({ ...u, role: role.kind, roleId: role.id, roleName: role.name, isAdmin: role.key === ADMIN_ROLE });

/** Active admins other than `exceptId`. There must always be at least one. */
const otherActiveAdmins = (exceptId: string) => prisma.user.count({ where: { id: { not: exceptId }, isActive: true, role: { key: ADMIN_ROLE } } });

/** A readable temporary password with letters and digits, e.g. "k7Qm-x2Lp-9wRt". */
function temporaryPassword() {
    for (;;) {
        const raw = randomToken(9).replace(/[-_]/g, '').slice(0, 12);
        if (raw.length === 12 && /\d/.test(raw) && /[A-Za-z]/.test(raw)) return raw.match(/.{4}/g)!.join('-');
    }
}

const email = z.email().transform((e) => e.toLowerCase());
const phone = z.string().trim().min(7).transform(normalizePhone);

const CreateBody = z
    .object({
        name: z.string().trim().min(1),
        email: email.optional(),
        phone: phone.optional(),
        /** A staff role. Leave out for a customer login. */
        roleId: z.string().optional(),
        /** For a customer login: the person (customer) whose plots they may see. */
        personId: z.string().optional(),
        /** Omit to generate a temporary password (returned once in the response). */
        password: passwordSchema.optional(),
    })
    .refine((b) => b.email ?? b.phone, { message: 'Email or phone is required', path: ['email'] })
    .refine((b) => !!b.roleId !== !!b.personId, {
        message: 'Choose a role for a staff login, or a customer for a customer login',
        path: ['roleId'],
    });

const UpdateBody = z.object({
    name: z.string().trim().min(1).optional(),
    email: email.nullable().optional(),
    phone: phone.nullable().optional(),
    roleId: z.string().optional(), // staff ↔ staff only
    isActive: z.boolean().optional(),
});

export const usersRouter = Router();
usersRouter.use(authenticate, requirePermission('users:manage'));

usersRouter.get('/', async (req, res) => {
    const q = z
        .object({ kind: z.enum(['STAFF', 'CUSTOMER']).optional(), roleId: z.string().optional(), personId: z.string().optional() })
        .parse(req.query);
    const users = await prisma.user.findMany({
        where: { personId: q.personId, roleId: q.roleId, role: q.kind ? { kind: q.kind } : undefined },
        select: userSelect,
        orderBy: { name: 'asc' },
    });
    res.json(users.map(out));
});

usersRouter.post('/', async (req, res) => {
    const body = CreateBody.parse(req.body);
    if (body.personId && !(await prisma.person.findUnique({ where: { id: body.personId } }))) throw notFound('Customer');
    const role = body.roleId
        ? await prisma.role.findUnique({ where: { id: body.roleId } })
        : await prisma.role.findUnique({ where: { key: CUSTOMER_ROLE } });
    if (!role) throw notFound('Role');
    if (body.roleId && role.kind !== 'STAFF') throw badRequest('Customer logins are made from the customer, not with a staff role');

    const password = body.password ?? temporaryPassword();
    const user = await prisma.user.create({
        data: {
            name: body.name,
            email: body.email,
            phone: body.phone,
            roleId: role.id,
            personId: body.personId,
            passwordHash: await hashPassword(password),
            mustChangePassword: !body.password,
        },
        select: userSelect,
    });
    // The temporary password is shown once: hand it to the user, it is not stored in plain text.
    res.status(201).json({ ...out(user), temporaryPassword: body.password ? undefined : password });
});

usersRouter.patch('/:id', async (req, res) => {
    const body = UpdateBody.parse(req.body);
    const me = currentUser(req);
    const user = await prisma.user.findUnique({ where: { id: idParam(req) }, include: { role: true } });
    if (!user) throw notFound('User');

    const roleChange = body.roleId !== undefined && body.roleId !== user.roleId;
    if (user.id === me.id && (body.isActive === false || roleChange)) {
        throw unprocessable("You can't switch off your own account or change your own role");
    }
    if (roleChange) {
        if (user.role.kind === 'CUSTOMER') throw badRequest('Customer logins cannot be turned into staff logins');
        const next = await prisma.role.findUnique({ where: { id: body.roleId } });
        if (!next) throw notFound('Role');
        if (next.kind !== 'STAFF') throw badRequest('Staff logins can only have a staff role');
    }
    const losesAdmin = user.role.key === ADMIN_ROLE && user.isActive && (body.isActive === false || roleChange);
    if (losesAdmin && !(await otherActiveAdmins(user.id))) {
        throw unprocessable('This is the last active admin. Make someone else an admin first.');
    }
    const nextEmail = body.email === undefined ? user.email : body.email;
    const nextPhone = body.phone === undefined ? user.phone : body.phone;
    if (!nextEmail && !nextPhone) throw badRequest('A user needs an email or a phone number');

    const updated = await prisma.user.update({ where: { id: user.id }, data: body, select: userSelect });
    if (body.isActive === false) await revokeAllSessions(user.id);
    res.json(out(updated));
});

/** Sets a new temporary password, unlocks the account and signs it out everywhere. */
usersRouter.post('/:id/reset-password', async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: idParam(req) } });
    if (!user) throw notFound('User');
    const password = temporaryPassword();
    const updated = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLoginAttempts: 0, lockedUntil: null },
        include: { role: true },
    });
    await revokeAllSessions(user.id);
    res.json({ user: publicUser(updated), temporaryPassword: password });
});
