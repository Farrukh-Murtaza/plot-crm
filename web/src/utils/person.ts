import type { NomineeDraft, Person } from '../types/types';

export const emptyPerson = (): Person => ({
    title: 'Mr.',
    name: '',
    cnic: '',
    fatherHusband: 'father',
    fatherHusbandName: '',
    email: '',
    address: '',
    phone: '',
    whatsapp: '',
    occupation: 'Business Owner',
    status: 'active',
});

export const emptyNominee = (ownerName = ''): NomineeDraft => ({
    person: { ...emptyPerson(), occupation: 'Other' },
    relation: 'S/O',
    relationName: ownerName,
});

/** A nominee is a full Person; derive the two Person fields the compact form doesn't ask for. */
export const nomineeToPerson = (draft: NomineeDraft): Person => ({
    ...draft.person,
    whatsapp: draft.person.whatsapp || draft.person.phone,
    fatherHusband: draft.relation === 'W/O' ? 'husband' : 'father',
    fatherHusbandName: draft.relationName,
});
