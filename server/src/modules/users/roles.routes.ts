import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import { idParam } from '../../lib/params.js';
import { badRequest, notFound, unprocessable } from '../../lib/errors.js';
import { authenticate, requirePermission } from '../../middleware/auth.js';
import { ADMIN_ROLE, PERMISSION_GROUPS, STAFF_PERMISSIONS, permissionsOf } from '../../auth/permissions.js';

const staffPermission = z.string().refine((p) => (STAFF_PERMISSIONS as readonly string[]).includes(p), { message: 'Unknown permission' });

const Body = z.object({
    name: z.string().trim().min(1).max(60),
    description: z.string().trim().max(300).nullable().optional(),
    permissions: z.array(staffPermission).max(200),
});

type RoleRow = { id: string; key: string | null; name: string; description: string | null; kind: 'STAFF' | 'CUSTOMER'; isSystem: boolean; permissions: string[]; _count?: { users: number } };

const out = (r: RoleRow) => ({
    id: r.id,
    key: r.key,
    name: r.name,
    description: r.description,
    kind: r.kind,
    isSystem: r.isSystem,
    /** Admin and Customer can't be changed; Admin always has everything. */
    locked: r.key === ADMIN_ROLE || r.kind === 'CUSTOMER',
    permissions: permissionsOf(r),
    users: r._count?.users ?? 0,
});

const nameTaken = async (name: string, exceptId?: string) =>
    !!(await prisma.role.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, id: exceptId ? { not: exceptId } : undefined } }));

/** Roles the admin manages: what each kind of login may do. */
export const rolesRouter = Router();
rolesRouter.use(authenticate);

/** The permission catalogue, grouped, with the words the admin screen shows. Any staff member may read it. */
rolesRouter.get('/catalogue', (_req, res) => {
    res.json(PERMISSION_GROUPS);
});

/** Staff roles are listed to anyone who manages users (for the role picker) or roles. */
rolesRouter.get('/', requirePermission('users:manage'), async (_req, res) => {
    const roles = await prisma.role.findMany({ include: { _count: { select: { users: true } } }, orderBy: [{ isSystem: 'desc' }, { name: 'asc' }] });
    res.json(roles.map(out));
});

rolesRouter.post('/', requirePermission('roles:manage'), async (req, res) => {
    const body = Body.parse(req.body);
    if (await nameTaken(body.name)) throw badRequest(`A role called "${body.name}" already exists`);
    const role = await prisma.role.create({ data: { name: body.name, description: body.description ?? null, permissions: [...new Set(body.permissions)], kind: 'STAFF' } });
    res.status(201).json(out(role));
});

rolesRouter.patch('/:id', requirePermission('roles:manage'), async (req, res) => {
    const body = Body.partial().parse(req.body);
    const role = await prisma.role.findUnique({ where: { id: idParam(req) } });
    if (!role) throw notFound('Role');
    if (role.key === ADMIN_ROLE || role.kind === 'CUSTOMER') throw unprocessable(`The ${role.name} role can't be changed`);
    if (body.name && (await nameTaken(body.name, role.id))) throw badRequest(`A role called "${body.name}" already exists`);

    const updated = await prisma.role.update({
        where: { id: role.id },
        data: {
            name: body.name,
            description: body.description,
            permissions: body.permissions ? [...new Set(body.permissions)] : undefined,
        },
        include: { _count: { select: { users: true } } },
    });
    res.json(out(updated));
});

/** Only a role nobody has can be deleted; Admin and Customer never. */
rolesRouter.delete('/:id', requirePermission('roles:manage'), async (req, res) => {
    const role = await prisma.role.findUnique({ where: { id: idParam(req) }, include: { _count: { select: { users: true } } } });
    if (!role) throw notFound('Role');
    if (role.isSystem) throw unprocessable(`The ${role.name} role can't be deleted`);
    if (role._count.users) throw unprocessable(`${role._count.users} user(s) have this role. Give them another role first.`);
    await prisma.role.delete({ where: { id: role.id } });
    res.status(204).end();
});
