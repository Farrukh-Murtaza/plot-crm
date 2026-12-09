import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUrlState } from '../../utils/useUrlState';
import { AlertTriangle, Copy, Eye, KeyRound, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import { CustomerStatusBadge } from '../../components/badges';
import { CUSTOMER_STATUS_OPTIONS } from '../../constants/customer';
import { CustomerForm } from '../../forms';
import { useCustomerList, useDeleteCustomer, useSaveCustomer, type CustomerRow } from '../../api/queries';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { PortalLoginPanel } from './PortalLoginPanel';
import type { Person } from '../../types/types';

const plotLabel = (p: { number: string; block: string }) => `#${p.block ? `${p.block}-` : ''}${p.number}`;

const STATUS_FILTERS = [{ value: 'all', label: 'All Statuses' }, ...CUSTOMER_STATUS_OPTIONS, { value: 'missing', label: 'Missing details' }];

export const Customers = () => {
    const navigate = useNavigate();
    const { can } = useAuth();
    const canWrite = can('customers:write');

    const [search, setSearch] = useState('');
    // ?filter=missing opens the "missing details" view (linked from the dashboard).
    const [statusFilter, setStatusFilter] = useUrlState('filter', 'all');
    const [page, setPage] = useState(1);
    // Search runs on the server; deferring keeps typing smooth while results load.
    const q = useDeferredValue(search.trim());
    const missingOnly = statusFilter === 'missing';
    const { data, isLoading, error: loadError } = useCustomerList({ q, status: missingOnly ? undefined : statusFilter, missing: missingOnly || undefined, page });
    const people = data?.items ?? [];
    const pageCount = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;

    const saveCustomer = useSaveCustomer();
    const deleteCustomer = useDeleteCustomer();

    // null = closed, 'new' = create, CustomerRow = edit / view / delete target
    const [formTarget, setFormTarget] = useState<CustomerRow | 'new' | null>(null);
    const [viewTarget, setViewTarget] = useState<CustomerRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
    const [loginTarget, setLoginTarget] = useState<CustomerRow | null>(null);

    const editing = formTarget && formTarget !== 'new' ? formTarget : undefined;

    const closeForm = () => {
        setFormTarget(null);
        saveCustomer.reset();
    };

    // Duplicate CNICs are refused by the server (409), shown under the form.
    const handleSave = (person: Person) =>
        saveCustomer.mutate(editing ? { ...person, id: editing.id } : person, { onSuccess: closeForm });

    const closeDelete = () => {
        setDeleteTarget(null);
        deleteCustomer.reset();
    };

    // Known up front from the list data; the server enforces the full rule (payments, logins…).
    const deleteBlocker = deleteTarget
        ? deleteTarget.propertiesOwned.length
            ? `Owns ${deleteTarget.propertiesOwned.length} plot(s). Set them to inactive instead.`
            : deleteTarget.nomineeOn.length
                ? `Is a nominee on ${deleteTarget.nomineeOn.length} plot(s). Remove the nominee first.`
                : null
        : null;

    const handleDelete = () => {
        if (!deleteTarget) return;
        deleteCustomer.mutate(deleteTarget.id, { onSuccess: closeDelete });
    };

    const updateSearch = (value: string) => {
        setSearch(value);
        setPage(1);
    };

    return (
        <DashboardLayout title="Customers" icon={Users}>
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <p className="text-sm text-muted-foreground">
                        {data ? `${data.total} customer${data.total === 1 ? '' : 's'}` : 'Loading…'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                <Button variant="secondary" className="flex items-center gap-2" onClick={() => navigate('/customers/duplicates')}>
                    <Copy size={16} />
                    Find duplicates
                </Button>
                {canWrite && (
                    <Button className="flex items-center gap-2" onClick={() => setFormTarget('new')}>
                        <Plus size={18} />
                        Add Customer
                    </Button>
                )}
                </div>
            </div>

            <div className="mb-6 flex flex-col gap-4 md:flex-row">
                <div className="flex-1">
                    <TextField
                        icon={Search}
                        type="text"
                        placeholder="Search by name, CNIC, phone or email..."
                        value={search}
                        onChange={(e) => updateSearch(e.target.value)}
                    />
                </div>
                <div className="min-w-44">
                    <Select
                        name="statusFilter"
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            setPage(1);
                        }}
                        options={STATUS_FILTERS}
                        placeholder=""
                    />
                </div>
            </div>

            <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="text-xs text-muted-foreground border-b border-border">
                                <th className="text-left py-3 px-4">Customer</th>
                                <th className="text-left py-3 px-4">CNIC</th>
                                <th className="text-left py-3 px-4">Phone</th>
                                <th className="text-left py-3 px-4">Properties</th>
                                <th className="text-center py-3 px-4">Status</th>
                                <th className="text-right py-3 px-4">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {people.map((person) => {
                                const links = { owned: person.propertiesOwned, nominated: person.nomineeOn };
                                return (
                                    <tr
                                        key={person.id}
                                        className="border-b border-border/50 hover:bg-muted/50 transition-colors"
                                    >
                                        <td className="py-3 px-4">
                                            <p className="text-sm font-medium text-foreground">
                                                {person.title} {person.name}
                                            </p>
                                            <p className="text-xs text-muted-foreground">{person.email || '—'}</p>
                                            {person.missing.length > 0 && (
                                                <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-warning" title="These were not in the source records. Edit the customer to fill them in.">
                                                    <AlertTriangle size={12} /> Missing {person.missing.join(', ')}
                                                </p>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 text-sm font-mono text-foreground">{person.cnic}</td>
                                        <td className="py-3 px-4 text-sm text-foreground whitespace-nowrap">{person.phone}</td>
                                        <td className="py-3 px-4 text-sm text-foreground">
                                            {links.owned.length > 0 && (
                                                <span>
                                                    Owns {links.owned.map(plotLabel).join(', ')}
                                                </span>
                                            )}
                                            {links.nominated.length > 0 && (
                                                <span className="block text-xs text-muted-foreground">
                                                    Nominee on {links.nominated.map(plotLabel).join(', ')}
                                                </span>
                                            )}
                                            {links.owned.length === 0 && links.nominated.length === 0 && (
                                                <span className="text-muted-foreground">—</span>
                                            )}
                                        </td>
                                        <td className="py-3 px-4 text-center">
                                            <CustomerStatusBadge status={person.status ?? 'active'} />
                                        </td>
                                        <td className="py-3 px-4">
                                            <div className="flex justify-end gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => setViewTarget(person)}
                                                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                    aria-label={`View ${person.name}`}
                                                >
                                                    <Eye size={16} className="text-muted-foreground" />
                                                </button>
                                                {can('users:manage') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setLoginTarget(person)}
                                                        className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                        aria-label={`Portal login for ${person.name}`}
                                                        title="Customer portal login"
                                                    >
                                                        <KeyRound size={16} className="text-muted-foreground" />
                                                    </button>
                                                )}
                                                {canWrite && (<>
                                                <button
                                                    type="button"
                                                    onClick={() => setFormTarget(person)}
                                                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                    aria-label={`Edit ${person.name}`}
                                                >
                                                    <Pencil size={16} className="text-muted-foreground" />
                                                </button>
                                                {can('customers:delete') && <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(person)}
                                                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                    aria-label={`Delete ${person.name}`}
                                                >
                                                    <Trash2 size={16} className="text-danger" />
                                                </button>}
                                                </>)}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}

                            {people.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center">
                                        <Users size={40} className="mx-auto text-muted-foreground mb-3" />
                                        <p className="text-sm text-muted-foreground">
                                            {loadError
                                                ? `Couldn't load customers: ${errorMessage(loadError)}`
                                                : isLoading
                                                    ? 'Loading…'
                                                    : q || statusFilter !== 'all'
                                                        ? 'No customers match your search.'
                                                        : 'No customers yet. They are added here or when a plot is booked.'}
                                        </p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {pageCount > 1 && (
                <div className="mt-4 flex items-center justify-end gap-3 text-sm">
                    <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                    <span className="text-muted-foreground">Page {page} of {pageCount}</span>
                    <Button variant="secondary" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}>Next</Button>
                </div>
            )}

            {/* Create / Edit */}
            <Modal
                isOpen={formTarget !== null}
                onClose={closeForm}
                title={editing ? 'Edit Customer' : 'Add Customer'}
                maxWidth="4xl"
            >
                {formTarget !== null && (
                    <CustomerForm
                        key={editing?.id ?? 'new'}
                        initialData={editing}
                        onSave={handleSave}
                        onCancel={closeForm}
                        isLoading={saveCustomer.isPending}
                        serverError={saveCustomer.error ? errorMessage(saveCustomer.error) : null}
                    />
                )}
            </Modal>

            {/* View */}
            <Modal
                isOpen={viewTarget !== null}
                onClose={() => setViewTarget(null)}
                title={viewTarget ? `${viewTarget.title} ${viewTarget.name}` : ''}
                maxWidth="lg"
            >
                {viewTarget && (
                    <div className="space-y-4 text-sm">
                        <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Status</span>
                            <CustomerStatusBadge status={viewTarget.status ?? 'active'} />
                        </div>
                        {[
                            [viewTarget.fatherHusband === 'husband' ? 'Husband' : 'Father', viewTarget.fatherHusbandName],
                            ['CNIC', viewTarget.cnic],
                            ['Phone', viewTarget.phone],
                            ['WhatsApp', viewTarget.whatsapp],
                            ['Email', viewTarget.email || '—'],
                            [
                                'Occupation',
                                viewTarget.occupation === 'Other' && viewTarget.customOccupation
                                    ? viewTarget.customOccupation
                                    : viewTarget.occupation,
                            ],
                            ['Address', viewTarget.address],
                        ].map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-4">
                                <span className="text-muted-foreground">{label}</span>
                                <span className="font-medium text-foreground text-right">{value}</span>
                            </div>
                        ))}

                        <div className="border-t border-border pt-4">
                            <p className="mb-2 font-semibold text-foreground">Properties</p>
                            {viewTarget.propertiesOwned.length === 0 && viewTarget.nomineeOn.length === 0 ? (
                                <p className="text-muted-foreground">Not linked to any property.</p>
                            ) : (
                                <ul className="space-y-1">
                                    {[...viewTarget.propertiesOwned.map((p) => ({ p, role: 'Owner' })),
                                    ...viewTarget.nomineeOn.map((p) => ({ p, role: 'Nominee' }))].map(({ p, role }) => (
                                        <li key={`${role}-${p.id}`}>
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/properties/${p.id}`)}
                                                className="text-primary hover:text-primary-hover"
                                            >
                                                Property {plotLabel(p)}
                                            </button>
                                            <span className="text-muted-foreground"> — {role}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Delete */}
            <Modal isOpen={loginTarget !== null} onClose={() => setLoginTarget(null)} title={loginTarget ? `Portal login: ${loginTarget.name}` : ''} maxWidth="md">
                {loginTarget && <PortalLoginPanel key={loginTarget.id} customer={loginTarget} onDone={() => setLoginTarget(null)} />}
            </Modal>

            <Modal isOpen={deleteTarget !== null} onClose={closeDelete} title="Delete Customer" maxWidth="md">
                {deleteTarget && (
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            Delete <span className="font-semibold">{deleteTarget.title} {deleteTarget.name}</span>? This cannot be undone.
                        </p>
                        {deleteCustomer.error && (
                            <p className="rounded-lg border border-danger/20 bg-danger/10 p-3 text-sm text-danger">
                                {errorMessage(deleteCustomer.error)}
                            </p>
                        )}
                        {deleteBlocker && (
                            <p className="rounded-lg border border-danger/20 bg-danger/10 p-3 text-sm text-danger">
                                Can't delete: {deleteBlocker}
                            </p>
                        )}
                        <div className="flex gap-3">
                            <Button variant="secondary" className="flex-1" onClick={closeDelete}>
                                Cancel
                            </Button>
                            <Button variant="danger" className="flex-1" onClick={handleDelete} disabled={!!deleteBlocker} loading={deleteCustomer.isPending}>
                                Delete
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>
        </DashboardLayout>
    );
};

export default Customers;
