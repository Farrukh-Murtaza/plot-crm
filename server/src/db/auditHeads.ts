/**
 * How the client's audit cash book ("Audit Motorway City") maps onto the
 * chart of accounts. Used by db/maintenance/reheadAudit.ts.
 *
 * Order of trust:
 *  1. The audit's own ledger number (l#) decides the head.
 *  2. Rows with no l# that the import put on a development work (1320 + a
 *     project tag) go to that work's head.
 *  3. Other rows with no l# go by their description.
 *  4. Rows already in 5990 stay there for review, as the client asked.
 */

/** Audit ledger number → account code. */
export const LEDGER_HEADS: Record<number, string> = {
    1: '5620', 2: '5620', 3: '5620', 4: '5620', 5: '5620', 6: '5620', // Misc Exp
    13: '5220', // Grass cutting: routine upkeep, not a capital work
    20: '1321', 21: '1321', 22: '1321', // Road
    30: '1322', 31: '1322', // Matti
    35: '5610', 36: '5610', // File Work
    40: '1323', 41: '1323', 42: '1323', 43: '1323', // Site office construction
    45: '1324', 46: '1324', // Masjid
    50: '1325', 51: '1325', 52: '1325', // Park / grass / plants
    55: '1326', // Boundary wall & topography
    60: '1327', // Electrification
    63: '1329', 64: '1329', // Contractor works (Ashraf Thekedar)
};

/** Development project tag (set by the import) → its capital head. */
export const PROJECT_HEADS: Record<string, string> = {
    'Roads': '1321',
    'Earth Filling': '1322',
    'Site Office': '1323',
    'Masjid': '1324',
    'Park & Plantation': '1325',
    'Boundary & Survey': '1326',
    'Electrification': '1327',
    'Main Gate': '1328',
    'General Development': '1329',
};

/**
 * Description rules for rows with no l#, first match wins. Only applied to
 * rows the import left on a broad head (see `RULE_SCOPE`).
 */
export const DESCRIPTION_RULES: { code: string; test: RegExp; why: string }[] = [
    { code: '5420', test: /aisha/i, why: 'accountant fee' },
    { code: '5230', test: /guard|gurad|\bjara\b/i, why: 'guard salary' },
    { code: '5220', test: /\bmali\b|mali\s*salary|ajmalmali/i, why: 'gardener (mali)' },
    { code: '1329', test: /\be+nt\b/i, why: 'bricks for development works' },
    { code: '5310', test: /electric|electricty|bijli/i, why: 'electricity bill' },
    { code: '5320', test: /water/i, why: 'water bill / pump' },
    { code: '5630', test: /rent|quarter|quatar/i, why: 'office / quarter rent' },
    { code: '5640', test: /refreshment/i, why: 'refreshments' },
    { code: '1520', test: /charpai|furniture/i, why: 'office furniture (asset)' },
    { code: '5620', test: /^\s*mis|bilty/i, why: 'miscellaneous' },
    { code: '5650', test: /battery|pump|boor|pipe|pipr/i, why: 'office supplies & repairs' },
    { code: '5660', test: /income\s*te?x|income\s*tax/i, why: 'income tax' },
    { code: '5610', test: /patwari|fard|\bnoc\b|\btma\b|naqsha|file/i, why: 'file work / approvals' },
    { code: '5410', test: /salar|salry|helper|driver|^\s*ajmal\s*$|awais/i, why: 'office staff salary' },
    { code: '5500', test: /flex|commission/i, why: 'marketing / commission' },
];

/** Old heads whose unnumbered rows are re-sorted by description. */
export const RULE_SCOPE = new Set(['5220', '5230', '5300', '5400', '5500', '5600', '5610']);

/** Broad heads that become groups once their lines have moved to sub-heads. */
export const BECOME_GROUPS = ['1320', '5300', '5400', '5600'];

/**
 * Where income-side lines on a head that becomes a group go (salary returned).
 * Keyed by a description test.
 */
export const RETURN_RULES: { code: string; test: RegExp }[] = [
    { code: '5230', test: /jara|guard/i },
    { code: '5410', test: /.*/ },
];

/** Contractors and suppliers. First match wins, so specific names come first. */
export const PAYEES: { name: string; category: string; test: RegExp }[] = [
    { name: 'Muzamal (Boundary Wall)', category: 'Civil works', test: /muzam[ai]l/i },
    { name: 'Taaj Engineering', category: 'Civil works', test: /taaj/i },
    { name: 'Jaffar Thekedar', category: 'Civil works', test: /ja+f+ar/i },
    { name: 'Mustafa Thekedar (Ghulam Mustafa)', category: 'Civil works', test: /mustafa/i },
    { name: 'Iqbal Thekedar', category: 'Road works', test: /iqbal/i },
    { name: 'Ramzan Thekedar / Mistri', category: 'Civil works', test: /ramzan/i },
    { name: 'Malik Arshad Thekedar', category: 'Civil works', test: /arshad/i },
    { name: 'Shahzad Mistri', category: 'Civil works', test: /shahzad|shazad/i },
    { name: 'Ashraf Thekedar (LHR)', category: 'Civil works', test: /\bashg?raf\b/i },
    { name: 'Sardar Khan (Matti)', category: 'Earth filling', test: /sardare?\s*khan/i },
    { name: 'Ali Sher (Matti)', category: 'Earth filling', test: /ali\s*sher/i },
    { name: 'Shafique (Grass & Plants)', category: 'Plantation', test: /shafique/i },
    { name: 'Usama Cement', category: 'Building material', test: /usama/i },
    { name: 'Mughal Steel', category: 'Building material', test: /mughal\s*steel/i },
    { name: 'Liaqat (Bajri)', category: 'Building material', test: /liaqat/i },
    { name: 'Zia ur Rehman (File Agent)', category: 'Approvals', test: /\bzia\b/i },
    { name: 'Naqsha Imran', category: 'Approvals', test: /imran/i },
    { name: 'Fakhar (Topography)', category: 'Survey', test: /fakhar\s*(topo|$)/i },
];

/** Heads whose lines get no payee: salaries are staff, not suppliers; 5990 waits for review. */
export const NO_PAYEE_HEADS = new Set(['5220', '5230', '5410', '5420', '5990']);

export interface AuditRow {
    /** Audit ledger number, if the row had one. */
    l: number | null;
    detail: string;
    /** Account code the import used. */
    code: string;
    /** Project tag the import used. */
    project: string | null;
}

export interface Heading {
    code: string;
    rule: string;
    payee: string | null;
    /** Other payees the description also matched (for review). */
    alsoMatched: string[];
}

export function headFor(row: AuditRow): Heading {
    let code: string;
    let rule: string;
    if (row.code === '5990') {
        code = '5990';
        rule = 'left for review';
    } else if (row.l != null && LEDGER_HEADS[row.l]) {
        code = LEDGER_HEADS[row.l]!;
        rule = `audit l# ${row.l}`;
    } else if (row.code === '1320' && row.project && PROJECT_HEADS[row.project]) {
        code = PROJECT_HEADS[row.project]!;
        rule = `work: ${row.project}`;
    } else if (RULE_SCOPE.has(row.code)) {
        const hit = DESCRIPTION_RULES.find((r) => r.test.test(row.detail));
        code = hit ? hit.code : BECOME_GROUPS.includes(row.code) ? '5990' : row.code;
        rule = hit ? `description: ${hit.why}` : 'no rule matched';
    } else {
        code = row.code;
        rule = 'unchanged';
    }

    const matches = NO_PAYEE_HEADS.has(code) ? [] : PAYEES.filter((p) => p.test.test(row.detail)).map((p) => p.name);
    return { code, rule, payee: matches[0] ?? null, alsoMatched: matches.slice(1) };
}
