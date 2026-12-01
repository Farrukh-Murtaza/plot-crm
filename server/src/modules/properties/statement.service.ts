import { prisma } from '../../lib/prisma.js';
import { ZERO } from '../../lib/money.js';
import { notFound } from '../../lib/errors.js';
import { PRICE_PAYMENT_TYPES } from './propertyMath.js';
import { summarize } from './properties.service.js';
import { duesByPlot } from '../society/dues.service.js';

/**
 * Account statement for one plot, as of today: the owner, price and plan,
 * every payment toward the price with a running total, other charges paid,
 * the installment schedule and monthly dues. Used by staff and the portal.
 */
export async function buildStatement(propertyId: string) {
    const property = await prisma.property.findUnique({
        where: { id: propertyId },
        include: {
            project: { select: { name: true } },
            ownerships: { where: { endedAt: null }, include: { person: true }, take: 1 },
            financials: true,
            installmentPlan: true,
            payments: { orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] },
        },
    });
    if (!property) throw notFound('Property');
    const settings = await prisma.settings.findUnique({ where: { id: 1 } });
    const [dues] = await duesByPlot([propertyId]);
    const summary = summarize(property);
    const owner = property.ownerships[0];

    // Payments of a cancelled sale belong to someone else's booking; leave them out.
    const live = property.payments.filter((p) => !p.cancellationId);
    let running = ZERO;
    const pricePayments = live
        .filter((p) => (PRICE_PAYMENT_TYPES as string[]).includes(p.type))
        .map((p) => {
            if (p.status === 'paid') running = running.plus(p.amount);
            return {
                id: p.id, date: p.date, receiptNo: p.receiptNo, description: p.description, type: p.type,
                method: p.method, status: p.status, amount: p.amount, runningTotal: running, personId: p.personId,
            };
        });
    const otherPayments = live
        .filter((p) => !(PRICE_PAYMENT_TYPES as string[]).includes(p.type) && p.status === 'paid')
        .map((p) => ({ id: p.id, date: p.date, receiptNo: p.receiptNo, description: p.description, type: p.type, amount: p.amount, personId: p.personId }));

    return {
        generatedAt: new Date(),
        company: settings && { name: settings.companyName, phone: settings.companyPhone, email: settings.companyEmail, address: settings.companyAddress },
        property: {
            id: property.id, number: property.number, block: property.block, street: property.street, size: property.size,
            status: property.status, isCorner: property.isCorner, isParkFace: property.isParkFace, project: property.project?.name ?? null,
        },
        owner: owner && {
            title: owner.person.title, name: owner.person.name, cnic: owner.person.cnic,
            fatherHusband: owner.person.fatherHusband, fatherHusbandName: owner.person.fatherHusbandName,
            phone: owner.person.phone, address: owner.person.address, registeredAt: owner.registeredAt,
        },
        terms: property.financials && {
            totalAmount: property.financials.totalAmount,
            ratePerMarla: property.financials.ratePerMarla,
            downPayment: property.financials.downPayment,
            bookingDate: property.financials.bookingDate,
            possessionDate: property.financials.possessionDate,
            plan: property.installmentPlan && {
                installmentType: property.installmentPlan.installmentType,
                planYears: property.installmentPlan.planYears,
                totalInstallments: property.installmentPlan.totalInstallments,
                installmentAmount: property.installmentPlan.installmentAmount,
                planStartDate: property.installmentPlan.planStartDate,
            },
        },
        summary,
        pricePayments,
        otherPayments,
        dues: dues ?? null,
    };
}
