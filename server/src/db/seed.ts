/**
 * Seeds the chart of accounts, default settings and the plot inventory.
 * Idempotent: safe to run again. Existing rows are left as they are, so
 * renames, bookings and status changes made in the app are never overwritten.
 *   npm run db:seed
 */
import { prisma } from '../lib/prisma.js';
import type { AccountType } from '../generated/prisma/client.js';
import { CHART_OF_ACCOUNTS, NORMAL_BALANCE, ROOT_TYPES, type CoaNode } from './chartOfAccounts.js';
import { PLOTS, PLOT_CATEGORIES, PLOT_STATUS } from './data/plots.js';
import { hashPassword } from '../lib/crypto.js';
import { passwordSchema } from '../modules/auth/passwordPolicy.js';
import { ADMIN_ROLE, DEFAULT_ROLES } from '../auth/permissions.js';

/** The ready-made roles. Existing ones are left alone, so the admin's changes are kept. */
async function seedRoles() {
    let added = 0;
    for (const r of DEFAULT_ROLES) {
        if (await prisma.role.findUnique({ where: { key: r.key } })) continue;
        await prisma.role.create({ data: { ...r, permissions: [...r.permissions] } });
        added++;
    }
    return added;
}

/** Creates the first admin from SEED_ADMIN_* env vars, only if no admin exists yet. */
async function seedAdmin() {
    if (await prisma.user.count({ where: { role: { key: ADMIN_ROLE } } })) return 'already exists';
    const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (!email || !password) return 'skipped: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env and re-run';
    passwordSchema.parse(password);
    await prisma.user.create({
        data: {
            name: process.env.SEED_ADMIN_NAME?.trim() || 'Administrator',
            email,
            role: { connect: { key: ADMIN_ROLE } },
            passwordHash: await hashPassword(password),
            mustChangePassword: true, // the seed password lives in .env: force a change at first login
        },
    });
    return `created ${email} (must change password at first sign-in)`;
}

async function seedPlots() {
    const data = PLOTS.map((p) => {
        const size = PLOT_CATEGORIES[p.categoryId];
        if (!size) throw new Error(`Plot ${p.number}: unknown category ${p.categoryId}`);
        return {
            number: p.number,
            block: p.block,
            street: p.street,
            size,
            widthFt: p.widthFt,
            lengthFt: p.lengthFt,
            isCorner: p.isCorner,
            isParkFace: p.isParkFace,
            isFortyFeet: p.isFortyFeet,
            status: PLOT_STATUS[p.status],
        };
    });
    // (block, number) is unique, so plots that already exist are skipped.
    const { count } = await prisma.property.createMany({ data, skipDuplicates: true });
    return count;
}

async function seedAccounts(nodes: CoaNode[], type: AccountType | null, parentId: string | null): Promise<number> {
    let count = 0;
    for (const node of nodes) {
        const accountType = type ?? ROOT_TYPES[node.code];
        if (!accountType) throw new Error(`Top-level account ${node.code} has no type in ROOT_TYPES`);

        const account = await prisma.account.upsert({
            where: { code: node.code },
            update: { isSystem: node.system ?? false },
            create: {
                code: node.code,
                name: node.name,
                type: accountType,
                normalBalance: node.normalBalance ?? NORMAL_BALANCE[accountType],
                isGroup: node.group ?? false,
                isSystem: node.system ?? false,
                description: node.description,
                parentId,
            },
        });
        count++;
        if (node.children) count += await seedAccounts(node.children, accountType, account.id);
    }
    return count;
}

async function main() {
    const accounts = await seedAccounts(CHART_OF_ACCOUNTS, null, null);
    console.log(`Chart of accounts: ${accounts} accounts`);

    await prisma.settings.upsert({
        where: { id: 1 },
        update: {},
        create: {
            id: 1,
            companyName: 'Your Housing Society',
            companyPhone: '',
            companyEmail: '',
            companyAddress: '',
            defaultRatePerMarla: '0',
            defaultCornerPremium: '0',
            defaultParkFacePremium: '0',
        },
    });
    console.log('Settings: ok');

    const plots = await seedPlots();
    console.log(`Plots: ${plots} added (${PLOTS.length - plots} already existed)`);

    console.log(`Roles: ${await seedRoles()} added`);
    console.log(`Admin user: ${await seedAdmin()}`);
}

main()
    .catch((err) => {
        console.error(err);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
