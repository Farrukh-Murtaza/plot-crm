import { useDeferredValue, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Button, Card, Select, TextField } from '../../components/ui';
import { useAuditLog, type AuditEntry } from '../../api/audit';
import { errorMessage } from '../../api/client';
import { formatDateTime } from '../../utils/helper';
import { WhoTabs } from './WhoTabs';
import { useWho, type Who } from './who';

/** Where an entry's record can be opened, if it has a page. */
const linkFor = (e: AuditEntry) => {
    if (!e.entityId) return null;
    if (e.entity === 'property') return `/properties/${e.entityId}`;
    if (e.entity === 'voucher') return `/vouchers/${e.entityId}`;
    if (e.entity === 'payment') return `/payments/${e.entityId}/receipt`;
    if (e.entity === 'project') return `/projects/${e.entityId}`;
    return null;
};

/** Every change made in the app: who, when and what. Admins only; shown as a tab in Settings. */
export const ActivityPanel = () => {
    const [who, setWho] = useWho();
    const [search, setSearch] = useState('');
    const q = useDeferredValue(search.trim());
    const [entity, setEntity] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<string | null>(null);
    const { data, isLoading, error, isFetching } = useAuditLog({ who, q: q || undefined, entity: entity || undefined, from: from || undefined, to: to || undefined, page });
    const pages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;
    const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

    return (
        <>
            <div className="mb-3"><WhoTabs who={who} onChange={(w: Who) => { setWho(w); setEntity(''); setPage(1); setOpen(null); }} /></div>
            <p className="mb-5 max-w-3xl text-sm text-muted-foreground">
                {who === 'staff'
                    ? 'Every change saved in the office app, newest first: payments, sales, customers, vouchers, settings and logins being added or changed.'
                    : 'What customers changed in the customer portal, newest first, such as their own password or profile.'}
                {' '}Passwords are never recorded.
            </p>
            <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-[1fr_12rem_10rem_10rem]">
                <TextField icon={Search} placeholder="Search what or who…" value={search} onChange={(e) => reset(setSearch)(e.target.value)} />
                <Select
                    name="entity"
                    value={entity}
                    onChange={(e) => reset(setEntity)(e.target.value)}
                    options={[{ value: '', label: 'Everything' }, ...(data?.entities ?? []).map((x) => ({ value: x, label: x[0]!.toUpperCase() + x.slice(1) }))]}
                    placeholder=""
                />
                <TextField type="date" aria-label="From" value={from} onChange={(e) => reset(setFrom)(e.target.value)} />
                <TextField type="date" aria-label="To" value={to} onChange={(e) => reset(setTo)(e.target.value)} />
            </div>
            {error && <p className="mb-4 text-sm text-danger">{errorMessage(error)}</p>}
            <Card className={`overflow-hidden ${isFetching ? 'opacity-70' : ''}`}>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="border-b border-border text-xs text-muted-foreground">
                                <th className="px-4 py-2 text-left">When</th>
                                <th className="px-4 py-2 text-left">Who</th>
                                <th className="px-4 py-2 text-left">What</th>
                                <th className="px-4 py-2 text-right" />
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">Loading…</td></tr>}
                            {data?.items.map((e) => {
                                const href = linkFor(e);
                                return (
                                    <tr key={e.id} className="border-b border-border/50 align-top">
                                        <td className="whitespace-nowrap px-4 py-2 text-muted-foreground">{formatDateTime(e.at)}</td>
                                        <td className="whitespace-nowrap px-4 py-2 text-foreground">{e.userName}</td>
                                        <td className="px-4 py-2">
                                            <p className="text-foreground">{href ? <Link to={href} className="hover:underline">{e.summary}</Link> : e.summary}</p>
                                            <p className="text-xs text-muted-foreground">{e.entity}</p>
                                            {open === e.id && (
                                                <pre className="mt-2 max-h-72 overflow-auto rounded-lg bg-muted p-3 text-xs text-foreground">
                                                    {JSON.stringify(e.details, null, 2) ?? '—'}
                                                </pre>
                                            )}
                                        </td>
                                        <td className="px-4 py-2 text-right">
                                            {e.details != null && (
                                                <button type="button" className="text-xs text-primary hover:underline" onClick={() => setOpen(open === e.id ? null : e.id)}>
                                                    {open === e.id ? 'Hide' : 'Details'}
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                            {data && data.items.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">Nothing recorded for these filters.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </Card>
            {pages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
                    <span>Page {page} of {pages} · {data?.total} changes</span>
                    <div className="flex gap-2">
                        <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                        <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                    </div>
                </div>
            )}
        </>
    );
};
