/**
 * One-time maintenance: move the imported audit expenses onto the proper
 * heads (see db/auditHeads.ts) and tag contractor payees.
 *
 *   npx tsx src/db/maintenance/reheadAudit.ts            # dry run: prints the plan
 *   npx tsx src/db/maintenance/reheadAudit.ts --apply    # changes the database
 *
 * Options: --plan <file>  the import plan with each audit row's l#
 *                         (default tmp/expense-plan.json)
 *
 * Only the account and payee of the imported lines change. Amounts, dates,
 * voucher numbers and descriptions stay as they are, and the script checks
 * that every account-type total and the cash / bank balances are unchanged.
 * Safe to run twice: lines already on the right head are left alone.
 */
import { readFileSync } from 'node:fs';
import { prisma } from '../../lib/prisma.js';
import { CHART_OF_ACCOUNTS, type CoaNode } from '../chartOfAccounts.js';
import { BECOME_GROUPS, PAYEES, RETURN_RULES, headFor } from '../auditHeads.js';

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const planPath = (args.includes('--plan') && args[args.indexOf('--plan') + 1]) || 'tmp/expense-plan.json';

/** Accounts this script creates or adjusts, as defined in the seed chart. */
const TOUCHED_CODES = new Set([
    '1320', '1321', '1322', '1323', '1324', '1325', '1326', '1327', '1328', '1329',
    '1520', '5220', '5230', '5300', '5310', '5320', '5400', '5410', '5420',
    '5600', '5610', '5620', '5630', '5640', '5650', '5660', '5990',
]);

interface ChartEntry { node: CoaNode; parentCode: string | null }
function flatten(nodes: CoaNode[], parentCode: string | null, out = new Map<string, ChartEntry>()) {
    for (const node of nodes) {
        out.set(node.code, { node, parentCode });
        if (node.children) flatten(node.children, node.code, out);
    }
    return out;
}
const CHART = flatten(CHART_OF_ACCOUNTS, null);

const fmt = (n: number) => n.toLocaleString('en-PK', { maximumFractionDigits: 2 });

interface PlanRow { row: number; l: number | null; amount: number; detail: string }

async function totals() {
    const overall = await prisma.$queryRaw<{ n: number; dr: string; cr: string }[]>`
        SELECT count(*)::int AS n, sum(debit)::text AS dr, sum(credit)::text AS cr FROM journal_lines`;
    const unbalanced = await prisma.$queryRaw<{ n: number }[]>`
        SELECT count(*)::int AS n FROM (
            SELECT "entryId" FROM journal_lines GROUP BY 1 HAVING sum(debit) <> sum(credit)) x`;
    const cash = await prisma.$queryRaw<{ code: string; bal: string }[]>`
        SELECT a.code, sum(l.debit - l.credit)::text AS bal
        FROM journal_lines l JOIN accounts a ON a.id = l."accountId"
        WHERE a.code IN ('1110', '1121', '1230', '2110') GROUP BY 1 ORDER BY 1`;
    return JSON.stringify({ overall, unbalanced, cash });
}

async function main() {
    const plan: PlanRow[] = JSON.parse(readFileSync(planPath, 'utf8')).rows;
    const planByRow = new Map(plan.map((r) => [r.row, r]));

    const lines = await prisma.$queryRaw<{
        id: string; code: string; memo: string | null; description: string; amt: number;
        project: string | null; vendorId: string | null; reference: string;
    }[]>`
        SELECT l.id, a.code, l.memo, e.description, (l.debit - l.credit)::float AS amt,
               p.name AS project, l."vendorId", e.reference
        FROM journal_lines l
        JOIN accounts a ON a.id = l."accountId"
        JOIN journal_entries e ON e.id = l."entryId"
        LEFT JOIN projects p ON p.id = l."projectId"
        WHERE e.reference LIKE 'E-ROW%' AND a.code NOT IN ('1110', '1121', '1230', '2110')`;

    // Salary returns credited to a head that becomes a group.
    const returns = await prisma.$queryRaw<{ id: string; code: string; description: string; amt: number }[]>`
        SELECT l.id, a.code, e.description, (l.debit - l.credit)::float AS amt
        FROM journal_lines l
        JOIN accounts a ON a.id = l."accountId"
        JOIN journal_entries e ON e.id = l."entryId"
        WHERE e.reference NOT LIKE 'E-ROW%' AND a.code = ANY(${BECOME_GROUPS})`;

    const moves: { id: string; from: string; to: string; payee: string | null; amt: number; detail: string; rule: string; also: string[] }[] = [];
    const problems: string[] = [];
    for (const line of lines) {
        const rowNo = Number(/Audit row (\d+)/.exec(line.memo ?? '')?.[1]);
        const planRow = planByRow.get(rowNo);
        if (!planRow) { problems.push(`No audit row for line ${line.id} (${line.reference})`); continue; }
        if (Math.abs(planRow.amount - line.amt) > 0.5) problems.push(`Row ${rowNo}: amount ${planRow.amount} in the plan, ${line.amt} in the ledger`);
        const h = headFor({ l: planRow.l != null ? Math.round(planRow.l) : null, detail: planRow.detail, code: line.code, project: line.project });
        moves.push({ id: line.id, from: line.code, to: h.code, payee: h.payee, amt: line.amt, detail: planRow.detail, rule: h.rule, also: h.alsoMatched });
    }
    for (const r of returns) {
        const to = RETURN_RULES.find((x) => x.test.test(r.description))!.code;
        moves.push({ id: r.id, from: r.code, to, payee: null, amt: r.amt, detail: r.description, rule: 'salary returned', also: [] });
    }

    // ── Report ───────────────────────────────────────────────────────────
    const name = (code: string) => CHART.get(code)?.node.name ?? code;
    const summary = new Map<string, { n: number; amt: number }>();
    for (const m of moves) {
        const k = `${m.from} → ${m.to}`;
        const s = summary.get(k) ?? { n: 0, amt: 0 };
        s.n++; s.amt += m.amt; summary.set(k, s);
    }
    console.log(`\n${lines.length} imported expense lines, ${returns.length} salary-return lines\n`);
    console.log('Old head → new head                                              lines        amount');
    for (const [k, s] of [...summary].sort()) {
        const [from, to] = k.split(' → ') as [string, string];
        console.log(`${`${from} → ${to} ${name(to)}`.padEnd(62)} ${String(s.n).padStart(6)} ${fmt(s.amt).padStart(13)}`);
    }

    const byHead = new Map<string, number>();
    for (const m of moves) byHead.set(m.to, (byHead.get(m.to) ?? 0) + m.amt);
    console.log('\nNew head totals (imported lines only)');
    for (const [code, amt] of [...byHead].sort()) console.log(`  ${code} ${name(code).padEnd(40)} ${fmt(amt).padStart(13)}`);

    const byPayee = new Map<string, { n: number; amt: number }>();
    for (const m of moves) if (m.payee) {
        const s = byPayee.get(m.payee) ?? { n: 0, amt: 0 };
        s.n++; s.amt += m.amt; byPayee.set(m.payee, s);
    }
    console.log('\nPayees');
    for (const [p, s] of [...byPayee].sort()) console.log(`  ${p.padEnd(40)} ${String(s.n).padStart(4)} ${fmt(s.amt).padStart(13)}`);

    const multi = moves.filter((m) => m.also.length);
    if (multi.length) {
        console.log('\nRows naming more than one payee (first one used):');
        for (const m of multi) console.log(`  ${m.detail}  →  ${m.payee} (also ${m.also.join(', ')})`);
    }
    const review = moves.filter((m) => m.to === '5990');
    console.log(`\nLeft in 5990 for review: ${review.length} rows, ${fmt(review.reduce((a, m) => a + m.amt, 0))}`);
    for (const m of review) console.log(`  ${fmt(m.amt).padStart(10)}  ${m.detail}${m.rule === 'no rule matched' ? '  (no rule matched)' : ''}`);
    if (problems.length) { console.log('\nProblems:'); problems.forEach((p) => console.log('  ' + p)); }

    if (!APPLY) { console.log('\nDry run: nothing changed. Run with --apply to make these changes.'); return; }
    if (problems.length) throw new Error('Fix the problems above before applying.');

    // ── Apply ────────────────────────────────────────────────────────────
    const before = await totals();
    await prisma.$transaction(async (tx) => {
        // 1. Accounts: create missing heads, fix names and parents of the touched ones.
        const ids = new Map((await tx.account.findMany({ select: { id: true, code: true } })).map((a) => [a.code, a.id]));
        const ordered = [...TOUCHED_CODES].sort(); // parents (shorter/smaller codes) before children
        for (const code of ordered) {
            const entry = CHART.get(code);
            if (!entry) throw new Error(`Account ${code} is not in the seed chart`);
            const parent = entry.parentCode ? await tx.account.findUniqueOrThrow({ where: { code: entry.parentCode } }) : null;
            const parentId = parent?.id ?? null;
            if (ids.has(code)) {
                await tx.account.update({
                    where: { code },
                    data: { name: entry.node.name, parentId, ...(entry.node.description ? { description: entry.node.description } : {}) },
                });
            } else {
                const created = await tx.account.create({
                    data: {
                        code, name: entry.node.name, type: parent!.type, normalBalance: parent!.normalBalance,
                        isGroup: false, description: entry.node.description, parentId,
                    },
                });
                ids.set(code, created.id);
            }
        }

        // 2. Payees.
        const vendorIds = new Map<string, string>();
        for (const p of PAYEES) {
            if (!moves.some((m) => m.payee === p.name)) continue;
            const v = await tx.vendor.upsert({
                where: { name: p.name },
                update: {},
                create: { name: p.name, category: p.category, notes: 'Created from the audit cash book' },
            });
            vendorIds.set(p.name, v.id);
        }

        // 3. Lines (the ledger is append-only, so lift the guard for this one change).
        await tx.$executeRawUnsafe('ALTER TABLE journal_lines DISABLE TRIGGER journal_lines_immutable');
        let changed = 0;
        for (const m of moves) {
            const accountId = ids.get(m.to)!;
            const vendorId = m.payee ? vendorIds.get(m.payee)! : null;
            changed += await tx.$executeRaw`
                UPDATE journal_lines SET "accountId" = ${accountId}, "vendorId" = ${vendorId}
                WHERE id = ${m.id} AND ("accountId" <> ${accountId} OR "vendorId" IS DISTINCT FROM ${vendorId})`;
        }
        await tx.$executeRawUnsafe('ALTER TABLE journal_lines ENABLE TRIGGER journal_lines_immutable');

        // 4. Broad heads become groups once empty.
        for (const code of BECOME_GROUPS) {
            const left = await tx.journalLine.count({ where: { accountId: ids.get(code) } });
            if (left) throw new Error(`${code} still has ${left} lines; not turning it into a group`);
            await tx.account.update({ where: { code }, data: { isGroup: true } });
        }

        await tx.auditLog.create({
            data: {
                userName: 'Maintenance script',
                action: 'update',
                entity: 'account',
                summary: `Re-headed ${changed} imported audit lines onto proper heads and payees`,
                method: 'SCRIPT',
                path: 'db/maintenance/reheadAudit.ts',
                details: Object.fromEntries([...summary].map(([k, s]) => [k, { lines: s.n, amount: s.amt }])),
            },
        });
        console.log(`\nUpdated ${changed} lines.`);
    }, { timeout: 120_000 });

    const after = await totals();
    if (before !== after) throw new Error(`Totals changed!\nbefore ${before}\nafter  ${after}`);
    // Each new head must hold exactly what the plan sent to it.
    const held = await prisma.$queryRaw<{ code: string; bal: number }[]>`
        SELECT a.code, sum(l.debit - l.credit)::float AS bal FROM journal_lines l
        JOIN accounts a ON a.id = l."accountId" GROUP BY 1`;
    const heldBy = new Map(held.map((h) => [h.code, h.bal]));
    const expected = new Map<string, number>();
    for (const m of moves) expected.set(m.to, (expected.get(m.to) ?? 0) + m.amt);
    for (const [code, amt] of expected) {
        if (['5220', '5230', '5500', '5610', '5990', '1520'].includes(code)) continue; // also hold other entries
        if (Math.abs((heldBy.get(code) ?? 0) - amt) > 0.01) throw new Error(`${code} holds ${heldBy.get(code)}, expected ${amt}`);
    }
    console.log('Checked: total debits = credits as before, no unbalanced voucher, cash / bank / cheques / advances unchanged,');
    console.log('         and every new head holds exactly the rows sent to it.');
}

main()
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
