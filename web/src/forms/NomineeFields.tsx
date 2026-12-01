import React from 'react';
import { CNICTextField, PhoneTextField, Select, Textarea, TextField } from '../components/ui';
import { RELATIONS, TITLES } from '../constants/contact';
import type { NomineeDraft, Person } from '../types/types';

interface NomineeFieldsProps {
    value: NomineeDraft;
    onChange: (next: NomineeDraft) => void;
}

/** Shared by EditOwnerForm and the Buyer step of EditPropertyForm. */
export const NomineeFields: React.FC<NomineeFieldsProps> = ({ value, onChange }) => {
    const setPerson = (patch: Partial<Person>) =>
        onChange({ ...value, person: { ...value.person, ...patch } });

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Select
                label="Title"
                name="nomineeTitle"
                value={value.person.title}
                options={TITLES.map((t) => ({ value: t, label: t }))}
                onChange={(e) => setPerson({ title: e.target.value as Person['title'] })}
                required
            />
            <TextField
                label="Nominee Full Name"
                name="nomineeName"
                value={value.person.name}
                onChange={(e) => setPerson({ name: e.target.value })}
                placeholder="Enter nominee name"
                required
            />
            <Select
                label="Relation"
                name="nomineeRelation"
                value={value.relation}
                options={RELATIONS.map((r) => ({ value: r, label: r }))}
                onChange={(e) => onChange({ ...value, relation: e.target.value as NomineeDraft['relation'] })}
                required
            />
            <TextField
                label={`${value.relation} Name`}
                name="nomineeRelationName"
                value={value.relationName}
                onChange={(e) => onChange({ ...value, relationName: e.target.value })}
                placeholder={`Enter ${value.relation} name`}
                required
            />
            <CNICTextField
                label="Nominee CNIC"
                name="nomineeCnic"
                value={value.person.cnic}
                onChange={(e) => setPerson({ cnic: e.target.value })}
                required
            />
            <PhoneTextField
                label="Nominee Phone"
                name="nomineePhone"
                value={value.person.phone}
                onChange={(e) => setPerson({ phone: e.target.value })}
                required
            />
            <TextField
                label="Nominee Email"
                name="nomineeEmail"
                type="email"
                value={value.person.email ?? ''}
                onChange={(e) => setPerson({ email: e.target.value })}
                placeholder="nominee@example.com"
            />
            <div className="md:col-span-2">
                <Textarea
                    label="Nominee Address"
                    name="nomineeAddress"
                    value={value.person.address}
                    onChange={(e) => setPerson({ address: e.target.value })}
                    rows={2}
                    required
                />
            </div>
        </div>
    );
};
