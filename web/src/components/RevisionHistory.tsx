import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { Card } from './ui';
import type { Revision } from '../api/accounting';
import { entryNo } from '../utils/accounting';
import { formatDateTime } from '../utils/helper';

const ACTION = { edit: 'Edited', void: 'Voided', reverse: 'Reversed' } as const;

/** Words for the fields a revision may list. Anything else shows its own key. */
const LABELS: Record<string, string> = {
    date: 'Date',
    description: 'Description',
    reference: 'Reference',
    amount: 'Amount',
    method: 'Method',
    type: 'Type',
    receiptNo: 'Receipt no.',
    notes: 'Notes',
    account: 'Head',
    vendor: 'Vendor',
    project: 'Project',
    billNo: 'Bill no.',
    paidBy: 'Paid by',
    lines: 'Lines',
    total: 'Total',
};

const show = (v: unknown): string => {
    if (v === null || v === undefined || v === '') return '—';
    if (Array.isArray(v)) return v.every((x) => typeof x === 'string') ? v.join(' · ') : `${v.length} item${v.length === 1 ? '' : 's'}`;
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
};

/** Fields whose value changed between before and after. */
const changes = (before: Record<string, unknown>, after: Record<string, unknown> | null) => {
    if (!after) return [];
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
    return keys.filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)).map((k) => ({ key: k, from: show(before[k]), to: show(after[k]) }));
};

/** Who changed what, when and why: shown under a voucher, payment or expense. */
export const RevisionHistory = ({ revisions, title = 'History' }: { revisions: Revision[]; title?: string }) => {
    if (!revisions.length) return null;
    return (
        <Card className="p-6 print:hidden">
            <h3 className="mb-4 flex items-center gap-2 text-base font-semibold text-foreground">
                <History size={18} className="text-muted-foreground" /> {title}
            </h3>
            <ol className="space-y-4">
                {revisions.map((r) => {
                    const diff = changes(r.before, r.after);
                    return (
                        <li key={r.id} className="relative border-l-2 border-border pl-4">
                            <p className="text-sm text-foreground">
                                <span className={`font-semibold ${r.action === 'edit' ? 'text-primary' : 'text-danger'}`}>{ACTION[r.action]}</span>
                                {' by '}
                                <span className="font-medium">{r.userName}</span>
                                <span className="text-muted-foreground"> · {formatDateTime(r.at)}</span>
                            </p>
                            <p className="mt-0.5 text-sm text-muted-foreground">“{r.reason}”</p>
                            {diff.length > 0 && (
                                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                                    {diff.map((d) => (
                                        <div key={d.key} className="contents">
                                            <dt className="text-muted-foreground">{LABELS[d.key] ?? d.key}</dt>
                                            <dd className="min-w-0 break-words">
                                                <span className="text-muted-foreground line-through">{d.from}</span>
                                                <span className="mx-1.5 text-muted-foreground">→</span>
                                                <span className="text-foreground">{d.to}</span>
                                            </dd>
                                        </div>
                                    ))}
                                </dl>
                            )}
                            {(r.reversalEntry || r.newEntry) && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    {r.reversalEntry && (
                                        <>Reversal <Link className="text-primary hover:underline" to={`/vouchers/${r.reversalEntry.id}`}>{r.reversalEntry.entryNo ? entryNo(r.reversalEntry.entryNo) : 'voucher'}</Link></>
                                    )}
                                    {r.reversalEntry && r.newEntry && ' · '}
                                    {r.newEntry && (
                                        <>New version <Link className="text-primary hover:underline" to={`/vouchers/${r.newEntry.id}`}>{r.newEntry.entryNo ? entryNo(r.newEntry.entryNo) : 'voucher'}</Link></>
                                    )}
                                </p>
                            )}
                        </li>
                    );
                })}
            </ol>
        </Card>
    );
};
