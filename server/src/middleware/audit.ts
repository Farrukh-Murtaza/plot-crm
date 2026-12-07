/**
 * Audit trail: every successful change made through the API (POST, PUT,
 * PATCH, DELETE by a signed-in user) is written to audit_logs with who,
 * when, what and the data sent. Sign-in/out, password-reset codes and the
 * public website's forms are left out.
 */
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const SKIP = [/^\/api\/auth\/(login|refresh|logout|forgot-password|verify-otp|reset-password)\b/, /^\/api\/public\//, /\/slip\/email$/];

const ENTITY: Record<string, string> = {
    users: 'user', customers: 'customer', properties: 'property', payments: 'payment', documents: 'document',
    accounts: 'account', 'journal-entries': 'voucher', 'fiscal-periods': 'fiscal period', settings: 'settings',
    projects: 'project', vendors: 'vendor', bills: 'bill', dues: 'dues', website: 'website', me: 'own profile',
    'saved-reports': 'saved report', auth: 'account security',
};

/** A trailing word in the path that says what happened. */
const VERB: Record<string, readonly [action: string, text: string]> = {
    void: ['void', 'Voided'],
    clear: ['clear', 'Marked cheque cleared for'],
    confirm: ['confirm', 'Marked received'],
    reverse: ['reverse', 'Reversed'],
    close: ['close', 'Closed'],
    reopen: ['reopen', 'Reopened'],
    'reset-password': ['reset-password', 'Reset the password of'],
    'change-password': ['change-password', 'Changed own password'],
    undo: ['undo', 'Undid'],
    sale: ['sale', 'Booked'],
    transfer: ['transfer', 'Transferred'],
    cancellation: ['cancel-sale', 'Cancelled the sale of'],
    nominee: ['nominee', 'Changed the nominee of'],
    terms: ['sale-terms', 'Changed the sale terms of'],
    notes: ['note', 'Added a note to'],
    merge: ['merge', 'Merged a duplicate into'],
    payments: ['payment', 'Recorded a payment on'],
    runs: ['dues-run', 'Ran monthly dues'],
    reorder: ['reorder', 'Reordered'],
};
const BY_METHOD: Record<string, readonly [string, string]> = { POST: ['create', 'Created'], PUT: ['update', 'Updated'], PATCH: ['update', 'Updated'], DELETE: ['delete', 'Deleted'] };

const isId = (s: string | undefined) => !!s && /^c[a-z0-9]{20,30}$/.test(s);
const SECRET = /pass(word)?|token|otp|secret|code$/i;

function redact(value: unknown, depth = 0): unknown {
    if (depth > 6 || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.slice(0, 200).map((v) => redact(v, depth + 1));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET.test(k) ? '•••' : redact(v, depth + 1)]));
}

/** A readable name for the thing changed, from what the route returned. */
function label(body: unknown): string {
    if (!body || typeof body !== 'object') return '';
    const b = body as Record<string, unknown>;
    if (typeof b.receiptNo === 'string') return `payment ${b.receiptNo}`;
    if (typeof b.number === 'string') return `plot ${b.block ? `${b.block}-` : ''}${b.number}`;
    if (typeof b.entryNo === 'number') return `JV-${String(b.entryNo).padStart(6, '0')}`;
    if (typeof b.name === 'string') return b.name;
    return '';
}

export function auditTrail(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl.split('?')[0]!;
    if (!MUTATING.has(req.method) || !path.startsWith('/api/') || SKIP.some((r) => r.test(path))) return next();

    let returned: unknown;
    const json = res.json.bind(res);
    res.json = (body: unknown) => { returned = body; return json(body); };

    res.on('finish', () => {
        const user = req.user;
        if (!user || res.statusCode >= 400) return;
        const parts = path.replace(/^\/api\//, '').split('/');
        const root = parts[0] ?? '';
        const entity = ENTITY[root] ?? root;
        const entityId = isId(parts[1]) ? parts[1]! : null;
        const last = [...parts].reverse().find((p) => !isId(p) && p !== root);
        const [action, verb]: readonly [string, string] = (last ? VERB[last] : undefined) ?? BY_METHOD[req.method] ?? ['change', 'Changed'];
        const what = label(returned) || (parts[1] && !isId(parts[1]) ? `${entity} ${parts.slice(1).filter((p) => !isId(p)).join(' ')}` : entity);
        const summary = ['change-password', 'dues-run'].includes(action) ? verb : `${verb} ${what}`.trim();

        const details = Buffer.isBuffer(req.body)
            ? { file: { type: req.get('content-type'), bytes: req.body.length } }
            : redact(req.body);
        const text = JSON.stringify(details ?? null);
        prisma.auditLog
            .create({
                data: {
                    userId: user.id, userName: user.name, action, entity, entityId, summary: summary.slice(0, 300),
                    method: req.method, path: path.slice(0, 300),
                    details: (text.length > 20_000 ? { truncated: true, size: text.length } : (details ?? undefined)) as Prisma.InputJsonValue | undefined,
                },
            })
            .catch((err) => console.error('Audit log failed:', err));
    });
    next();
}
