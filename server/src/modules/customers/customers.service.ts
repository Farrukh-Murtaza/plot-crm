import type { Tx } from '../../lib/prisma.js';
import { notFound } from '../../lib/errors.js';
import type { PersonRefInput } from './person.schema.js';

/**
 * Resolves a buyer/nominee: an existing person by id, or a new person.
 * A "new" person whose CNIC already exists is reused, never duplicated
 * (one real person = one Person record).
 */
export async function resolvePerson(tx: Tx, ref: PersonRefInput) {
    if ('personId' in ref) {
        const person = await tx.person.findUnique({ where: { id: ref.personId } });
        if (!person) throw notFound('Customer');
        return person;
    }
    const existing = await tx.person.findUnique({ where: { cnic: ref.person.cnic } });
    return existing ?? tx.person.create({ data: ref.person });
}
