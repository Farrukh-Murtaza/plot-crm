import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import { CustomerStatusBadge } from '../../components/badges';
import { CUSTOMER_STATUS_OPTIONS } from '../../constants/customer';
import { CustomerForm } from '../../forms';
import { deletePerson, getDeleteBlocker, getPersonLinks, savePerson, usePeople, useProperties } from '../../data/store';
import type { Person } from '../../types/types';

const STATUS_FILTERS = [{ value: 'all', label: 'All Statuses' }, ...CUSTOMER_STATUS_OPTIONS];

export const Customers = () => {
    const navigate = useNavigate();
    const people = usePeople();
    const properties = useProperties();

    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    // null = closed, 'new' = create, Person = edit / view / delete target
    const [formTarget, setFormTarget] = useState<Person | 'new' | null>(null);
    const [viewTarget, setViewTarget] = useState<Person | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<Person | null>(null);

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        return people.filter((person) => {
            const matchesSearch =
                !term ||
                person.name.toLowerCase().includes(term) ||
                person.cnic.includes(term) ||
                person.phone.includes(term) ||
                (person.email ?? '').toLowerCase().includes(term);
            const matchesStatus = statusFilter === 'all' || (person.status ?? 'active') === statusFilter;
            return matchesSearch && matchesStatus;
        });
    }, [people, search, statusFilter]);

    const editing = formTarget && formTarget !== 'new' ? formTarget : undefined;

    // CNIC is the natural key for a person; two records with one CNIC are the bug this prevents.
    const validate = (candidate: Person) =>
        people.some((p) => p.id !== editing?.id && p.cnic === candidate.cnic)
            ? 'Another customer already has this CNIC.'
            : null;

    const handleSave = (person: Person) => {
        savePerson(editing ? { ...person, id: editing.id } : person);
        setFormTarget(null);
    };

    const closeDelete = () => setDeleteTarget(null);

    // Known up front, so the dialog can explain why Delete is disabled instead of failing on click.
    const deleteBlocker = deleteTarget?.id ? getDeleteBlocker(deleteTarget.id, properties) : null;

    const handleDelete = () => {
        if (!deleteTarget?.id) return;
        if (deletePerson(deleteTarget.id).ok) closeDelete();
    };

    const viewLinks = viewTarget?.id ? getPersonLinks(viewTarget.id, properties) : null;

    return (
        <DashboardLayout>
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-3xl font-bold text-foreground">Customers</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {filtered.length} of {people.length} customers
                    </p>
                </div>
                <Button className="flex items-center gap-2" onClick={() => setFormTarget('new')}>
                    <Plus size={18} />
                    Add Customer
                </Button>
            </div>

            <div className="mb-6 flex flex-col gap-4 md:flex-row">
                <div className="flex-1">
                    <TextField
                        icon={Search}
                        type="text"
                        placeholder="Search by name, CNIC, phone or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="min-w-44">
                    <Select
                        name="statusFilter"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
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
                            {filtered.map((person) => {
                                const links = getPersonLinks(person.id!, properties);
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
                                        </td>
                                        <td className="py-3 px-4 text-sm font-mono text-foreground">{person.cnic}</td>
                                        <td className="py-3 px-4 text-sm text-foreground whitespace-nowrap">{person.phone}</td>
                                        <td className="py-3 px-4 text-sm text-foreground">
                                            {links.owned.length > 0 && (
                                                <span>
                                                    Owns {links.owned.map((p) => `#${p.number}`).join(', ')}
                                                </span>
                                            )}
                                            {links.nominated.length > 0 && (
                                                <span className="block text-xs text-muted-foreground">
                                                    Nominee on {links.nominated.map((p) => `#${p.number}`).join(', ')}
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
                                                <button
                                                    type="button"
                                                    onClick={() => setFormTarget(person)}
                                                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                    aria-label={`Edit ${person.name}`}
                                                >
                                                    <Pencil size={16} className="text-muted-foreground" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(person)}
                                                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                                                    aria-label={`Delete ${person.name}`}
                                                >
                                                    <Trash2 size={16} className="text-danger" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}

                            {filtered.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="py-12 text-center">
                                        <Users size={40} className="mx-auto text-muted-foreground mb-3" />
                                        <p className="text-sm text-muted-foreground">No customers match your search.</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Create / Edit */}
            <Modal
                isOpen={formTarget !== null}
                onClose={() => setFormTarget(null)}
                title={editing ? 'Edit Customer' : 'Add Customer'}
                maxWidth="4xl"
            >
                {formTarget !== null && (
                    <CustomerForm
                        key={editing?.id ?? 'new'}
                        initialData={editing}
                        onSave={handleSave}
                        onCancel={() => setFormTarget(null)}
                        validate={validate}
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
                {viewTarget && viewLinks && (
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
                            {viewLinks.owned.length === 0 && viewLinks.nominated.length === 0 ? (
                                <p className="text-muted-foreground">Not linked to any property.</p>
                            ) : (
                                <ul className="space-y-1">
                                    {[...viewLinks.owned.map((p) => ({ p, role: 'Owner' })),
                                    ...viewLinks.nominated.map((p) => ({ p, role: 'Nominee' }))].map(({ p, role }) => (
                                        <li key={`${role}-${p.id}`}>
                                            <button
                                                type="button"
                                                onClick={() => navigate(`/properties/${p.id}`)}
                                                className="text-primary hover:text-primary-hover"
                                            >
                                                Property #{p.number}
                                            </button>
                                            <span className="text-muted-foreground"> — {role}, Block {p.block}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                )}
            </Modal>

            {/* Delete */}
            <Modal isOpen={deleteTarget !== null} onClose={closeDelete} title="Delete Customer" maxWidth="md">
                {deleteTarget && (
                    <div className="space-y-4">
                        <p className="text-sm text-foreground">
                            Delete <span className="font-semibold">{deleteTarget.title} {deleteTarget.name}</span>? This cannot be undone.
                        </p>
                        {deleteBlocker && (
                            <p className="rounded-lg border border-danger/20 bg-danger/10 p-3 text-sm text-danger">
                                Can't delete: {deleteBlocker}
                            </p>
                        )}
                        <div className="flex gap-3">
                            <Button variant="secondary" className="flex-1" onClick={closeDelete}>
                                Cancel
                            </Button>
                            <Button variant="danger" className="flex-1" onClick={handleDelete} disabled={!!deleteBlocker}>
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
