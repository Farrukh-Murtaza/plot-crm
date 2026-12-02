import type { UserRole } from '../generated/prisma/client.js';

/**
 * Every protected route requires a permission, never a role directly.
 * To change what a role can do, edit ROLE_PERMISSIONS below.
 */
export const PERMISSIONS = [
    'users:manage', // create staff/customer logins, change roles, reset passwords
    'settings:manage',

    'customers:read',
    'customers:write',

    'properties:read',
    'properties:write', // add plots, edit plot details
    'sales:write', // book/sell a plot, change sale terms, transfer, nominee

    'payments:read',
    'payments:write', // record customer payments

    'accounts:read', // chart of accounts, ledgers
    'accounts:write', // add / rename / deactivate accounts
    'journal:read',
    'journal:write', // manual vouchers, reversals
    'periods:manage', // open / close fiscal periods (locks posting)
    'projects:write', // society phases and development works
    'expenses:write', // vendors, bills, paying bills
    'billing:write', // run monthly dues billing
    'website:manage', // public website: prices, contact details, amenities
    'enquiries:manage', // website contact-form enquiries
    'reports:read',

    'portal:self', // customer portal: own plots, payments and receipts only
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const STAFF_ALL = PERMISSIONS.filter((p) => p !== 'portal:self');

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
    ADMIN: STAFF_ALL,

    /** Daily accounts work: receipts, vouchers, ledgers and reports. Read-only on customers & plots. */
    ACCOUNTANT: [
        'customers:read',
        'properties:read',
        'payments:read',
        'payments:write',
        'accounts:read',
        'journal:read',
        'journal:write',
        'reports:read',
        'expenses:write',
        'billing:write',
        'enquiries:manage',
    ],

    /** Only their own plots, payments and payment slips. */
    CUSTOMER: ['portal:self'],
};

export const hasPermission = (role: UserRole, permission: Permission) => ROLE_PERMISSIONS[role].includes(permission);
