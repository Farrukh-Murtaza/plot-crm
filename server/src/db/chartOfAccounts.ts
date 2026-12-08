import type { AccountType, BalanceSide } from '../generated/prisma/client.js';

/**
 * Default chart of accounts for a housing society / real-estate developer.
 *
 * Numbering: 1xxx Assets · 2xxx Liabilities · 3xxx Equity · 4xxx Revenue · 5xxx Expenses.
 * Leave gaps so accountants can add accounts (e.g. 1122 for a second bank).
 *
 * `system: true` accounts are used by automatic posting rules (see
 * modules/posting/postingRules.ts). Don't renumber them without updating
 * SYSTEM_ACCOUNTS.
 */
export interface CoaNode {
    code: string;
    name: string;
    group?: boolean;
    system?: boolean;
    /** Only for contra accounts, e.g. accumulated depreciation (an asset with a credit balance). */
    normalBalance?: BalanceSide;
    description?: string;
    children?: CoaNode[];
}

export const ROOT_TYPES: Record<string, AccountType> = {
    '1000': 'ASSET',
    '2000': 'LIABILITY',
    '3000': 'EQUITY',
    '4000': 'REVENUE',
    '5000': 'EXPENSE',
};

export const NORMAL_BALANCE: Record<AccountType, BalanceSide> = {
    ASSET: 'DEBIT',
    EXPENSE: 'DEBIT',
    LIABILITY: 'CREDIT',
    EQUITY: 'CREDIT',
    REVENUE: 'CREDIT',
};

export const CHART_OF_ACCOUNTS: CoaNode[] = [
    {
        code: '1000', name: 'Assets', group: true, children: [
            {
                code: '1100', name: 'Cash & Bank', group: true, children: [
                    { code: '1110', name: 'Cash in Hand', system: true },
                    {
                        code: '1120', name: 'Bank Accounts', group: true, children: [
                            { code: '1121', name: 'Bank - Main Account', system: true, description: 'Rename to your bank, add 1122, 1123… for more accounts' },
                        ],
                    },
                ],
            },
            {
                code: '1200', name: 'Receivables', group: true, children: [
                    { code: '1210', name: 'Plot Sale Receivables', system: true, description: 'Installments due from buyers' },
                    { code: '1220', name: 'Member Dues Receivable', system: true, description: 'Monthly development / maintenance charges billed but not collected' },
                    { code: '1230', name: 'Cheques in Hand', system: true, description: 'Received cheques not yet cleared' },
                    { code: '1240', name: 'Advances to Contractors & Staff' },
                ],
            },
            {
                code: '1300', name: 'Land & Development', group: true, children: [
                    { code: '1310', name: 'Land Held for Development', description: 'Cost of raw land' },
                    {
                        code: '1320', name: 'Development Work-in-Progress', group: true,
                        description: 'Building works that add to the plots\' value: capitalised, later moved into plot cost',
                        children: [
                            { code: '1321', name: 'Roads' },
                            { code: '1322', name: 'Earth Filling (Matti)' },
                            { code: '1323', name: 'Site Office Construction' },
                            { code: '1324', name: 'Masjid' },
                            { code: '1325', name: 'Parks & Plantation' },
                            { code: '1326', name: 'Boundary Wall & Survey' },
                            { code: '1327', name: 'Electrification & Street Lights' },
                            { code: '1328', name: 'Main Gate' },
                            { code: '1329', name: 'General Development Works', description: 'Contractor works not tied to one item (Ashraf Thekedar, Jaffar Thekedar…)' },
                        ],
                    },
                    { code: '1330', name: 'Plot Inventory', system: true, description: 'Cost of developed, unsold plots' },
                ],
            },
            {
                code: '1500', name: 'Fixed Assets', group: true, children: [
                    { code: '1510', name: 'Vehicles & Machinery' },
                    { code: '1520', name: 'Office Equipment & Furniture' },
                    { code: '1530', name: 'Buildings (Site Office, Club, Mosque)' },
                    { code: '1590', name: 'Accumulated Depreciation', normalBalance: 'CREDIT' },
                ],
            },
        ],
    },
    {
        code: '2000', name: 'Liabilities', group: true, children: [
            {
                code: '2100', name: 'Customer Liabilities', group: true, children: [
                    { code: '2110', name: 'Customer Advances / Booking Money', system: true, description: 'Money received from buyers before revenue is recognised' },
                    { code: '2120', name: 'Security Deposits', system: true },
                ],
            },
            {
                code: '2200', name: 'Payables', group: true, children: [
                    { code: '2210', name: 'Contractor & Vendor Payables', system: true },
                    { code: '2220', name: 'Retention Money Payable', system: true },
                    { code: '2230', name: 'Accrued Expenses' },
                    { code: '2240', name: 'Dealer Commission Payable' },
                ],
            },
            {
                code: '2300', name: 'Taxes Payable', group: true, children: [
                    { code: '2310', name: 'Withholding Tax Payable' },
                    { code: '2320', name: 'Sales Tax Payable' },
                ],
            },
            { code: '2400', name: 'Loans' },
        ],
    },
    {
        code: '3000', name: 'Equity', group: true, children: [
            { code: '3100', name: "Owners' / Partners' Capital" },
            { code: '3200', name: 'Drawings', normalBalance: 'DEBIT' },
            { code: '3300', name: 'Retained Earnings', system: true },
            { code: '3900', name: 'Opening Balance Equity', system: true, description: 'Balancing account for opening balances' },
        ],
    },
    {
        code: '4000', name: 'Revenue', group: true, children: [
            { code: '4100', name: 'Plot Sales', system: true },
            { code: '4200', name: 'Transfer Fees', system: true },
            { code: '4300', name: 'Monthly Development / Maintenance Charges', system: true },
            { code: '4400', name: 'Late Payment Surcharge', system: true },
            { code: '4500', name: 'Possession, NOC & Documentation Charges', system: true },
            { code: '4900', name: 'Other Income', system: true },
        ],
    },
    {
        code: '5000', name: 'Expenses', group: true, children: [
            { code: '5100', name: 'Cost of Plots Sold', system: true },
            {
                code: '5200', name: 'Estate Maintenance', group: true, children: [
                    { code: '5210', name: 'Road Repair & Maintenance' },
                    { code: '5220', name: 'Landscaping & Gardeners (Mali)' },
                    { code: '5230', name: 'Security Guards' },
                    { code: '5240', name: 'Sanitation & Waste Collection' },
                    { code: '5250', name: 'Street Lights & Electrical Repairs' },
                ],
            },
            {
                code: '5300', name: 'Utilities', group: true, children: [
                    { code: '5310', name: 'Electricity Bills' },
                    { code: '5320', name: 'Water Bills' },
                ],
            },
            {
                code: '5400', name: 'Salaries & Wages', group: true, children: [
                    { code: '5410', name: 'Office Staff Salaries' },
                    { code: '5420', name: 'Accountant Fee' },
                ],
            },
            { code: '5500', name: 'Marketing & Dealer Commissions' },
            {
                code: '5600', name: 'Admin & Office Expenses', group: true, children: [
                    { code: '5610', name: 'File Work, Approvals & NOC', description: 'TMA approvals, NOC, maps (naqsha), patwari, fard and file work' },
                    { code: '5620', name: 'Miscellaneous Expenses' },
                    { code: '5630', name: 'Office Rent' },
                    { code: '5640', name: 'Refreshments' },
                    { code: '5650', name: 'Office Supplies & Repairs' },
                    { code: '5660', name: 'Taxes & Fees' },
                ],
            },
            { code: '5700', name: 'Depreciation' },
            { code: '5800', name: 'Bank Charges' },
            { code: '5990', name: 'Unclassified - needs review', description: 'Imported without a clear head; move to the right head with the ledger\'s Move button' },
        ],
    },
];
