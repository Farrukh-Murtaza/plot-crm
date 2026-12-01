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

/** What's missing for a new buyer (null if the person exists or is complete). */
export const buyerProblem = (p: Person): string | null =>
    !p.id && (!p.name.trim() || !p.phone.trim() || !p.cnic.trim() || !p.fatherHusbandName.trim() || !p.address.trim())
        ? 'Buyer name, CNIC, father/husband name, phone and address are required.'
        : null;
