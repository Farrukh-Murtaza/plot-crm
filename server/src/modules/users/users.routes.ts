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

const userSelect = {
    id: true, name: true, email: true, phone: true, role: true, personId: true, isActive: true,
    mustChangePassword: true, lockedUntil: true, lastLoginAt: true, createdAt: true,
} as const;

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
        role: z.enum(['ADMIN', 'ACCOUNTANT', 'CUSTOMER']),
        /** Required for CUSTOMER: the person (customer) whose plots they may see. */
        personId: z.string().optional(),
        /** Omit to generate a temporary password (returned once in the response). */
        password: passwordSchema.optional(),
    })
    .refine((b) => b.email ?? b.phone, { message: 'Email or phone is required', path: ['email'] })
    .refine((b) => (b.role === 'CUSTOMER') === !!b.personId, {
        message: 'personId is required for customers and not allowed for staff',
        path: ['personId'],
    });

const UpdateBody = z.object({
    name: z.string().trim().min(1).optional(),
    email: email.nullable().optional(),
    phone: phone.nullable().optional(),
    role: z.enum(['ADMIN', 'ACCOUNTANT']).optional(), // staff ↔ staff only
    isActive: z.boolean().optional(),
});

export const usersRouter = Router();
usersRouter.use(authenticate, requirePermission('users:manage'));

usersRouter.get('/', async (req, res) => {
    const { role, personId } = z.object({ role: z.enum(['ADMIN', 'ACCOUNTANT', 'CUSTOMER']).optional(), personId: z.string().optional() }).parse(req.query);
    res.json(await prisma.user.findMany({ where: { role, personId }, select: userSelect, orderBy: { name: 'asc' } }));
});

usersRouter.post('/', async (req, res) => {
    const body = CreateBody.parse(req.body);
    if (body.personId && !(await prisma.person.findUnique({ where: { id: body.personId } }))) throw notFound('Customer');

    const password = body.password ?? temporaryPassword();
    const user = await prisma.user.create({
        data: {
            name: body.name,
            email: body.email,
            phone: body.phone,
            role: body.role,
            personId: body.personId,
            passwordHash: await hashPassword(password),
            mustChangePassword: !body.password,
        },
        select: userSelect,
    });
    // The temporary password is shown once: hand it to the user, it is not stored in plain text.
    res.status(201).json({ ...user, temporaryPassword: body.password ? undefined : password });
});

usersRouter.patch('/:id', async (req, res) => {
    const body = UpdateBody.parse(req.body);
    const me = currentUser(req);
    const user = await prisma.user.findUnique({ where: { id: idParam(req) } });
    if (!user) throw notFound('User');

    if (user.id === me.id && (body.isActive === false || (body.role && body.role !== 'ADMIN'))) {
        throw unprocessable("You can't deactivate or demote your own account");
    }
    if (body.role && user.role === 'CUSTOMER') throw badRequest('Customer logins cannot be turned into staff logins');
    const nextEmail = body.email === undefined ? user.email : body.email;
    const nextPhone = body.phone === undefined ? user.phone : body.phone;
    if (!nextEmail && !nextPhone) throw badRequest('A user needs an email or a phone number');

    const updated = await prisma.user.update({ where: { id: user.id }, data: body, select: userSelect });
    if (body.isActive === false || body.role) await revokeAllSessions(user.id);
    res.json(updated);
});

/** Sets a new temporary password, unlocks the account and signs it out everywhere. */
usersRouter.post('/:id/reset-password', async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: idParam(req) } });
    if (!user) throw notFound('User');
    const password = temporaryPassword();
    const updated = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLoginAttempts: 0, lockedUntil: null },
    });
    await revokeAllSessions(user.id);
    res.json({ user: publicUser(updated), temporaryPassword: password });
});
