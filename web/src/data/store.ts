import { useMemo } from 'react';
import type { Person, PropertyDetail } from '../types/types';
import { getAllPropertyDetails, mockPeople } from './data';
import { createStore, useStore } from './createStore';

/**
 * Normalized storage: `properties` keep only the ownership / nominee *links*;
 * the Person objects live once, in `people`. `owner` and `nomineePerson` on a
 * PropertyDetail are resolved on read (see `resolveProperty`).
 */
interface DataState {
    people: Person[];
    properties: PropertyDetail[];
}

/** Drops the resolved people so each Person is stored only once, in `people`. */
const strip = (property: PropertyDetail): PropertyDetail => {
    const stripped = { ...property };
    delete stripped.owner;
    delete stripped.nomineePerson;
    return stripped;
};

const seed = (): DataState => ({
    people: mockPeople,
    properties: getAllPropertyDetails().map(strip),
});

// bump the version suffix whenever the stored shape changes
export const dataStore = createStore<DataState>('royal-estates:v1:data', seed);

export const resolveProperty = (property: PropertyDetail, people: Person[]): PropertyDetail => ({
    ...property,
    owner: property.ownership ? people.find((p) => p.id === property.ownership!.personId) : undefined,
    nomineePerson: property.nominee ? people.find((p) => p.id === property.nominee!.nomineePersonId) : undefined,
});

/* ------------------------------- hooks ----------------------------------- */

export const usePeople = (): Person[] => useStore(dataStore).people;

export const useProperties = (): PropertyDetail[] => {
    const { people, properties } = useStore(dataStore);
    return useMemo(() => properties.map((p) => resolveProperty(p, people)), [people, properties]);
};

export const useProperty = (id: string | undefined): PropertyDetail | undefined => {
    const properties = useProperties();
    return useMemo(() => properties.find((p) => p.id === id), [properties, id]);
};

/* ------------------------------- actions --------------------------------- */

/** Create (no id) or update (has id). Returns the saved person. */
export const savePerson = (person: Person): Person => {
    const saved: Person = { ...person, id: person.id ?? crypto.randomUUID() };
    dataStore.set((prev) => ({
        ...prev,
        people: prev.people.some((p) => p.id === saved.id)
            ? prev.people.map((p) => (p.id === saved.id ? saved : p))
            : [saved, ...prev.people],
    }));
    return saved;
};

/** What a person is attached to. Used to block deleting people that properties depend on. */
export const getPersonLinks = (personId: string, properties: PropertyDetail[]) => ({
    owned: properties.filter((p) => p.ownership?.personId === personId),
    nominated: properties.filter((p) => p.nominee?.nomineePersonId === personId),
});

/** Why this person can't be deleted, or null if they can. */
export const getDeleteBlocker = (personId: string, properties: PropertyDetail[]): string | null => {
    const { owned, nominated } = getPersonLinks(personId, properties);
    if (owned.length > 0) {
        return `Owns ${owned.length} propert${owned.length === 1 ? 'y' : 'ies'}. Transfer or remove the ownership first.`;
    }
    if (nominated.length > 0) {
        return `Is the nominee on ${nominated.length} propert${nominated.length === 1 ? 'y' : 'ies'}. Remove the nominee first.`;
    }
    return null;
};

export const deletePerson = (id: string): { ok: true } | { ok: false; reason: string } => {
    const reason = getDeleteBlocker(id, dataStore.get().properties);
    if (reason) return { ok: false, reason };
    dataStore.set((prev) => ({ ...prev, people: prev.people.filter((p) => p.id !== id) }));
    return { ok: true };
};

/** Upserts a property together with the people it references. */
export const saveProperty = (detail: PropertyDetail): void => {
    if (detail.owner) savePerson(detail.owner);
    if (detail.nomineePerson) savePerson(detail.nomineePerson);

    dataStore.set((prev) => ({
        ...prev,
        properties: prev.properties.some((p) => p.id === detail.id)
            ? prev.properties.map((p) => (p.id === detail.id ? strip(detail) : p))
            : [...prev.properties, strip(detail)],
    }));
};

export const resetData = () => dataStore.reset();
