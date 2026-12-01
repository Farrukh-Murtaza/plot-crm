import { prisma } from '../../lib/prisma.js';
import { ZERO, Decimal } from '../../lib/money.js';
import { notFound } from '../../lib/errors.js';
import { PRICE_PAYMENT_TYPES, buildSchedule } from './propertyMath.js';

/**
 * Everything the Property Detail page needs: plot, current owner, nominee,
 * sale terms, payments, and a computed financial summary + installment schedule.
 */
export async function getPropertyDetail(id: string, opts: { includeInternal: boolean }) {
    const property = await prisma.property.findUnique({
        where: { id },
        include: {
            project: { select: { id: true, name: true } },
            ownerships: { where: { endedAt: null }, include: { person: true }, orderBy: { registeredAt: 'desc' }, take: 1 },
            financials: true,
            installmentPlan: true,
            payments: { orderBy: [{ date: 'desc' }, { createdAt: 'desc' }] },
            documents: opts.includeInternal ? { orderBy: { uploadedAt: 'desc' } } : false,
            cancellations: opts.includeInternal ? { orderBy: { cancelledAt: 'desc' }, include: { person: { select: { id: true, name: true } } } } : false,
            notes: opts.includeInternal ? { orderBy: { createdAt: 'desc' } } : false,
            transfers: opts.includeInternal ? { orderBy: { transferDate: 'desc' }, include: { fromPerson: { select: { id: true, name: true } }, toPerson: { select: { id: true, name: true } } } } : false,
        },
    });
    if (!property) throw notFound('Property');

    const ownership = property.ownerships[0] ?? null;
    const nominee = ownership
        ? await prisma.propertyNominee.findFirst({
              where: { propertyId: id, ownerPersonId: ownership.personId },
              include: { nominee: true },
              orderBy: { createdAt: 'desc' },
          })
        : null;

    const { ownerships: _o, ...rest } = property;
    return {
        ...rest,
        ownership: ownership && { id: ownership.id, personId: ownership.personId, registeredAt: ownership.registeredAt },
        owner: ownership?.person ?? null,
        nominee: nominee && { id: nominee.id, relation: nominee.nomineeRelation, relationName: nominee.nomineeRelationName, createdAt: nominee.createdAt },
        nomineePerson: nominee?.nominee ?? null,
        summary: summarize(property),
    };
}

type WithMoney = {
    financials: { totalAmount: Decimal; downPayment: Decimal } | null;
    installmentPlan: {
        planStartDate: Date; installmentType: Parameters<typeof buildSchedule>[0]['installmentType'];
        totalInstallments: number; installmentAmount: Decimal;
    } | null;
    /** Payments with a cancellationId belong to a cancelled sale and are ignored. */
    payments: { status: string; type: string; amount: Decimal; cancellationId?: string | null }[];
};

export function summarize(p: WithMoney) {
    const totalPaid = p.payments
        .filter((x) => x.status === 'paid' && !x.cancellationId && (PRICE_PAYMENT_TYPES as string[]).includes(x.type))
        .reduce((sum, x) => sum.plus(x.amount), ZERO);

    if (!p.financials) return { totalAmount: null, totalPaid, pendingAmount: null, schedule: [], nextDue: null };

    const totalAmount = p.financials.totalAmount;
    const pendingAmount = Decimal.max(totalAmount.minus(totalPaid), 0);
    const schedule = p.installmentPlan
        ? buildSchedule({
              planStartDate: p.installmentPlan.planStartDate,
              installmentType: p.installmentPlan.installmentType,
              totalInstallments: p.installmentPlan.totalInstallments,
              installmentAmount: p.installmentPlan.installmentAmount,
              remaining: Decimal.max(totalAmount.minus(p.financials.downPayment), 0),
              paidTowardsPlan: Decimal.max(totalPaid.minus(p.financials.downPayment), 0),
          })
        : [];
    const counts = { paid: 0, pending: 0, overdue: 0 };
    for (const s of schedule) {
        if (s.status === 'paid') counts.paid++;
        else counts.pending++;
        if (s.status === 'overdue') counts.overdue++;
    }
    const next = schedule.find((s) => s.status !== 'paid') ?? null;

    return {
        totalAmount,
        totalPaid,
        pendingAmount,
        paidInstallments: counts.paid,
        pendingInstallments: counts.pending,
        overdueInstallments: counts.overdue,
        nextDue: next && { number: next.number, date: next.dueDate, amount: next.balance },
        schedule,
    };
}
