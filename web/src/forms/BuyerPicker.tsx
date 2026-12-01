import { AsyncSelect } from '../components/ui/AsyncSelect';
import { Button } from '../components/ui/Button';
import { searchCustomers } from '../api/queries';
import { emptyPerson } from '../utils/person';
import type { Person } from '../types/types';
import { PersonFields } from './PersonFields';

/** People returned by the search, so picking one fills the form without another request. */
const peopleCache = new Map<string, Person>();

interface BuyerPickerProps {
    value: Person;
    onChange: (person: Person) => void;
    /** People who can't be picked, e.g. the current owner on a transfer. */
    excludeIds?: string[];
}

/** Pick an existing customer, or fill in a new one. */
export const BuyerPicker = ({ value, onChange, excludeIds = [] }: BuyerPickerProps) => (
    <div className="space-y-6">
        <AsyncSelect
            label="Existing customer (optional)"
            name="existingBuyer"
            value={value.id ?? ''}
            placeholder="Search by name, CNIC or phone..."
            helperText="Pick someone already in the system, or fill in a new buyer below."
            loadOptions={async (term) => {
                const people = (await searchCustomers(term)).filter((p) => !excludeIds.includes(p.id!));
                people.forEach((p) => peopleCache.set(p.id!, p));
                return people.map((p) => ({ value: p.id!, label: `${p.name} · ${p.cnic}` }));
            }}
            initialOptions={value.id ? [{ value: value.id, label: `${value.name} · ${value.cnic}` }] : []}
            onChange={(e) => onChange(peopleCache.get(e.target.value) ?? emptyPerson())}
        />

        {value.id ? (
            <div className="flex items-center justify-between rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
                <div>
                    <p className="font-medium text-foreground">{value.title} {value.name}</p>
                    <p className="text-muted-foreground">{value.cnic} · {value.phone}</p>
                </div>
                <Button type="button" variant="secondary" onClick={() => onChange(emptyPerson())}>
                    New buyer instead
                </Button>
            </div>
        ) : (
            <PersonFields value={value} onChange={(patch) => onChange({ ...value, ...patch })} />
        )}
    </div>
);

