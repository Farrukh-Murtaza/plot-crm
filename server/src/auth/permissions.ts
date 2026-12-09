/**
 * Every protected route requires a permission, never a role directly.
 * Roles live in the database (Settings → Roles & permissions); this file is the
 * catalogue of what can be ticked, with the words the admin screen shows.
 */

export interface PermissionInfo {
    key: string;
    label: string;
    help: string;
}
export interface PermissionGroup {
    key: string;
    label: string;
    permissions: readonly PermissionInfo[];
}

const p = (key: string, label: string, help: string) => ({ key, label, help }) as const;

export const PERMISSION_GROUPS = [
    {
        key: 'dashboard',
        label: 'Dashboard',
        permissions: [
            p('dashboard:view', 'See the dashboard', 'Plot counts and the things that need attention.'),
            p('dashboard:money', 'See money figures', 'Cash, bank, receivables and collections on the dashboard.'),
        ],
    },
    {
        key: 'customers',
        label: 'Customers',
        permissions: [
            p('customers:read', 'View', 'Customer list and details.'),
            p('customers:write', 'Add & edit', 'Add customers and change their details.'),
            p('customers:merge', 'Merge duplicates', 'Join two customer records into one.'),
            p('customers:delete', 'Delete', 'Remove a customer who has no plots or payments.'),
        ],
    },
    {
        key: 'plots',
        label: 'Plots & sales',
        permissions: [
            p('properties:read', 'View plots', 'Plot list, availability, plot details and documents.'),
            p('properties:write', 'Add & edit plots', 'Add plots, change plot details, notes and documents.'),
            p('sales:write', 'Book & sell', 'Book or sell a plot, change sale terms, transfer, nominee.'),
            p('sales:cancel', 'Cancel a sale', 'Cancel a booking or sale and settle the refund.'),
        ],
    },
    {
        key: 'payments',
        label: 'Payments',
        permissions: [
            p('payments:read', 'View', 'Payments, receipts, statements and dues.'),
            p('payments:write', 'Record', "Record payments and the day's collections, clear cheques."),
            p('payments:edit', 'Edit', 'Correct a saved payment. The old entry is kept in its history.'),
            p('payments:void', 'Void', 'Cancel a payment and reverse its voucher.'),
        ],
    },
    {
        key: 'expenses',
        label: 'Expenses',
        permissions: [
            p('expenses:read', 'View', 'Bills, expenses and vendors.'),
            p('expenses:write', 'Record', 'Record expenses and pay bills.'),
            p('expenses:edit', 'Edit', 'Correct a saved expense. The old entry is kept in its history.'),
            p('expenses:void', 'Void', 'Cancel an expense and reverse its vouchers.'),
            p('vendors:manage', 'Manage vendors', 'Add vendors and change their details.'),
        ],
    },
    {
        key: 'vouchers',
        label: 'Vouchers',
        permissions: [
            p('journal:read', 'View', 'Vouchers and the cash book.'),
            p('journal:write', 'Post', 'Post vouchers and cash book entries, move ledger lines.'),
            p('journal:edit', 'Edit', 'Correct a hand-typed voucher. The old one is kept in its history.'),
            p('journal:reverse', 'Reverse', 'Reverse a voucher, or void the payment or expense behind it.'),
            p('journal:check', 'Mark checked', 'Tick vouchers as checked against the paper records.'),
        ],
    },
    {
        key: 'accounts',
        label: 'Accounts',
        permissions: [
            p('accounts:read', 'View', 'Chart of accounts, ledgers and fiscal periods.'),
            p('accounts:write', 'Add & edit accounts', 'Add, rename or switch off accounts.'),
            p('periods:manage', 'Close periods', 'Open, close and reopen fiscal periods.'),
            p('billing:write', 'Run dues billing', 'Bill monthly dues, or undo a run.'),
            p('projects:write', 'Development projects', 'Add and change society phases and development works.'),
        ],
    },
    {
        key: 'reports',
        label: 'Reports',
        permissions: [
            p('reports:portfolio', 'Reports page', 'Payments, inventory, customers and installments reports.'),
            p('reports:trial-balance', 'Trial balance', 'Debit and credit totals of every account.'),
            p('reports:income-statement', 'Profit & loss', 'Income and expenses for a period.'),
            p('reports:balance-sheet', 'Balance sheet', 'Assets, liabilities and equity on a date.'),
            p('reports:export', 'Export to Excel', 'Download lists and reports as Excel files.'),
        ],
    },
    {
        key: 'website',
        label: 'Website',
        permissions: [
            p('website:manage', 'Edit website', 'Public website prices, contact details and amenities.'),
            p('enquiries:manage', 'Enquiries', 'Read and answer website enquiries.'),
        ],
    },
    {
        key: 'admin',
        label: 'Administration',
        permissions: [
            p('users:manage', 'Users', 'Create logins, reset passwords, switch users off.'),
            p('roles:manage', 'Roles', 'Create roles and choose what each can do.'),
            p('settings:manage', 'Company settings', 'Company details and defaults.'),
            p('audit:read', 'Activity log', 'See who did what, and when.'),
        ],
    },
] as const satisfies readonly PermissionGroup[];

/** The customer portal; only ever given to customer roles, never shown on the staff grid. */
export const PORTAL_PERMISSION = 'portal:self';

type Group = (typeof PERMISSION_GROUPS)[number];
export type Permission = Group['permissions'][number]['key'] | typeof PORTAL_PERMISSION;

export const STAFF_PERMISSIONS: readonly Permission[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((x) => x.key));
export const PERMISSIONS: readonly Permission[] = [...STAFF_PERMISSIONS, PORTAL_PERMISSION];

export const isPermission = (s: string): s is Permission => (PERMISSIONS as readonly string[]).includes(s);

/** Keys of the two roles that always exist. */
export const ADMIN_ROLE = 'admin';
export const CUSTOMER_ROLE = 'customer';

/**
 * What a role grants. Admin always gets every staff permission, so a permission
 * added in a later release reaches admins without touching the database.
 */
export function permissionsOf(role: { key: string | null; kind: 'STAFF' | 'CUSTOMER'; permissions: string[] }): Permission[] {
    if (role.key === ADMIN_ROLE) return [...STAFF_PERMISSIONS];
    if (role.kind === 'CUSTOMER') return [PORTAL_PERMISSION];
    return role.permissions.filter((x): x is Permission => isPermission(x) && x !== PORTAL_PERMISSION);
}

/** Starting rights of the ready-made roles. The admin can change all but Admin and Customer. */
export const DEFAULT_ROLES: { key: string; name: string; description: string; kind: 'STAFF' | 'CUSTOMER'; isSystem: boolean; permissions: readonly Permission[] }[] = [
    { key: ADMIN_ROLE, name: 'Admin', description: 'Can do everything. Cannot be changed.', kind: 'STAFF', isSystem: true, permissions: STAFF_PERMISSIONS },
    {
        key: 'accountant',
        name: 'Accountant',
        description: 'Day-to-day accounts: payments, expenses, vouchers, ledgers and reports.',
        kind: 'STAFF',
        isSystem: false,
        permissions: [
            'dashboard:view',
            'dashboard:money',
            'customers:read',
            'properties:read',
            'payments:read',
            'payments:write',
            'payments:void',
            'expenses:read',
            'expenses:write',
            'vendors:manage',
            'journal:read',
            'journal:write',
            'journal:reverse',
            'journal:check',
            'accounts:read',
            'billing:write',
            'reports:portfolio',
            'reports:trial-balance',
            'reports:income-statement',
            'reports:balance-sheet',
            'reports:export',
            'enquiries:manage',
        ],
    },
    {
        key: 'cashier',
        name: 'Cashier / Receptionist',
        description: 'Takes payments at the counter and prints receipts.',
        kind: 'STAFF',
        isSystem: false,
        permissions: ['dashboard:view', 'customers:read', 'properties:read', 'payments:read', 'payments:write'],
    },
    {
        key: 'sales',
        name: 'Sales / Dealer',
        description: 'Customers, plot availability, bookings and sales.',
        kind: 'STAFF',
        isSystem: false,
        permissions: ['dashboard:view', 'customers:read', 'customers:write', 'properties:read', 'sales:write', 'payments:read', 'enquiries:manage'],
    },
    {
        key: 'viewer',
        name: 'Viewer',
        description: 'Looks only. Sees the reports the admin ticks.',
        kind: 'STAFF',
        isSystem: false,
        permissions: ['dashboard:view', 'customers:read', 'properties:read', 'payments:read', 'expenses:read', 'journal:read', 'accounts:read'],
    },
    { key: CUSTOMER_ROLE, name: 'Customer', description: 'Customer portal: own plots, payments and receipts only.', kind: 'CUSTOMER', isSystem: true, permissions: [PORTAL_PERMISSION] },
];
