import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Copy, GitMerge } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal } from '../../components/ui';
import { useDuplicateCustomers, useMergeCustomers, type DuplicateGroup } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';

type Person = DuplicateGroup['people'][number];
const plot = (p: { id: string; number: string; block: string }) => `${p.block ? `${p.block}-` : ''}${p.number}`;

/** Customers that look like the same person, with a merge that keeps one record. */
export const DuplicateCustomers = () => {
    const navigate = useNavigate();
    const canWrite = useAuth().can('customers:merge');
    const { data: groups, isLoading, error } = useDuplicateCustomers();
    const merge = useMergeCustomers();
    const [pending, setPending] = useState<{ keep: Person; from: Person } | null>(null);

    const close = () => { setPending(null); merge.reset(); };

    return (
        <DashboardLayout title="Possible duplicates" icon={Copy} onBack={() => navigate('/customers')}>
            <p className="mb-6 max-w-3xl text-sm text-muted-foreground">
                Customers with the same phone number or a very similar name. If two records are the same person, merge them:
                plots, payments, nominee links and ledger balances move to the record you keep, and its missing details are filled
                from the other. The other record is hidden, not deleted. Check carefully: two different people can share a name.
            </p>
            {error && <p className="text-sm text-danger">{errorMessage(error)}</p>}
            {isLoading && <p className="text-muted-foreground">Looking for duplicates…</p>}
            {groups && groups.length === 0 && <Card className="p-8 text-center text-muted-foreground">No likely duplicates found.</Card>}

            <div className="space-y-5">
                {groups?.map((g) => (
                    <Card key={g.people.map((p) => p.id).join()} className="p-5">
                        <p className="mb-3 text-sm font-medium text-warning">{g.reason}</p>
                        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                            {g.people.map((p) => (
                                <div key={p.id} className="rounded-lg border border-border p-4 text-sm">
                                    <p className="font-semibold text-foreground">{p.title} {p.name}</p>
                                    <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
                                        <dt className="text-muted-foreground">CNIC</dt><dd className="font-mono">{p.cnic}</dd>
                                        <dt className="text-muted-foreground">Phone</dt><dd>{p.phone}</dd>
                                        <dt className="text-muted-foreground">Father/Husband</dt><dd>{p.fatherHusbandName}</dd>
                                        <dt className="text-muted-foreground">Address</dt><dd>{p.address}</dd>
                                        <dt className="text-muted-foreground">Plots</dt>
                                        <dd>{p.plots.length ? p.plots.map((x) => <Link key={x.id} to={`/properties/${x.id}`} className="mr-2 text-primary hover:underline">{plot(x)}</Link>) : '—'}</dd>
                                        <dt className="text-muted-foreground">Payments</dt><dd>{p.payments}</dd>
                                    </dl>
                                    {p.missing.length > 0 && <p className="mt-2 flex items-center gap-1 text-xs text-warning"><AlertTriangle size={12} /> Missing {p.missing.join(', ')}</p>}
                                    {canWrite && (
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {g.people.filter((o) => o.id !== p.id).map((o) => (
                                                <Button key={o.id} variant="secondary" onClick={() => setPending({ keep: p, from: o })}>
                                                    <GitMerge size={14} className="mr-1" /> Keep this, merge {o.name.split(' ')[0]} in
                                                </Button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </Card>
                ))}
            </div>

            <Modal isOpen={!!pending} onClose={close} title="Merge customers" maxWidth="md">
                {pending && (
                    <div className="space-y-4 text-sm">
                        <p className="text-foreground">
                            Keep <b>{pending.keep.title} {pending.keep.name}</b> ({pending.keep.cnic}) and merge
                            {' '}<b>{pending.from.title} {pending.from.name}</b> ({pending.from.cnic}) into it?
                        </p>
                        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                            <li>{pending.from.plots.length} plot(s) and {pending.from.payments} payment(s) move to the kept record.</li>
                            <li>Their ledger balances move with one merge voucher; nothing in the books is edited.</li>
                            <li>Missing details on the kept record are filled from the other one.</li>
                            <li>This can't be undone from the app.</li>
                        </ul>
                        {merge.error && <p role="alert" className="text-danger">{errorMessage(merge.error)}</p>}
                        <div className="flex justify-end gap-2 border-t border-border pt-4">
                            <Button variant="secondary" onClick={close}>Cancel</Button>
                            <Button variant="danger" loading={merge.isPending} onClick={() => merge.mutate({ keepId: pending.keep.id, fromId: pending.from.id }, { onSuccess: close })}>
                                Merge
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </DashboardLayout>
    );
};

export default DuplicateCustomers;
