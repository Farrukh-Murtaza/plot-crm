import { formatDateTime } from '../utils/helper';
/**
 * API responses → the view types the existing components already use.
 * Keeping this in one place means components don't care about string money,
 * ISO timestamps or field names that differ between server and UI.
 */
import type {
    InstallmentPlan,
    Payment,
    Person,
    PropertyDetail,
    PropertyFinancialData,
} from '../types/types';
import type {
    ApiFinancials,
    ApiInstallmentPlan,
    ApiPayment,
    ApiPerson,
    ApiPortfolioItem,
    ApiPropertyBase,
    ApiPropertyDetail,
    ApiPropertyListItem,
    ApiSummary,
    Money,
    PersonInput,
} from './types';

export const num = (value: Money | number | null | undefined): number => (value == null ? 0 : Number(value));

/** "2026-12-01T00:00:00.000Z" → "2026-12-01". DATE columns are UTC midnight, so slicing is exact. */
export const day = (iso: string | null | undefined): string | undefined => (iso ? iso.slice(0, 10) : undefined);

export const toPerson = (p: ApiPerson): Person => ({
    id: p.id,
    title: p.title,
    name: p.name,
    cnic: p.cnic,
    fatherHusband: p.fatherHusband,
    fatherHusbandName: p.fatherHusbandName,
    email: p.email ?? '',
    address: p.address,
    phone: p.phone,
    whatsapp: p.whatsapp,
    occupation: p.occupation,
    customOccupation: p.customOccupation ?? undefined,
    status: p.status,
});

/** Person → request body: drops the id and anything the API doesn't accept. */
export const toPersonInput = (p: Person): PersonInput => ({
    title: p.title,
    name: p.name.trim(),
    cnic: p.cnic.trim(),
    fatherHusband: p.fatherHusband,
    fatherHusbandName: p.fatherHusbandName.trim(),
    email: p.email?.trim() ?? '',
    address: p.address.trim(),
    phone: p.phone.trim(),
    whatsapp: (p.whatsapp || p.phone).trim(),
    occupation: p.occupation,
    customOccupation: p.occupation === 'Other' ? p.customOccupation?.trim() || undefined : undefined,
    status: p.status,
});

export const toPayment = (p: ApiPayment): Payment => ({
    id: p.id,
    propertyId: p.propertyId,
    date: day(p.date)!,
    description: p.description,
    receiptNo: p.receiptNo,
    amount: num(p.amount),
    // transfer_fee shows under "Other" in the existing type filter.
    type: p.type === 'transfer_fee' ? 'other' : p.type,
    status: p.status,
    method: p.method,
    notes: p.notes ?? undefined,
    cancelled: !!p.cancellationId,
    voidReason: p.voidReason ?? undefined,
    voidedBy: p.voidedBy ?? undefined,
    bounced: p.bounced,
    chequeClearedAt: day(p.chequeClearedAt),
});

const toFinancialData = (propertyId: string, f: ApiFinancials | null, s: ApiSummary): PropertyFinancialData | undefined =>
    f
        ? {
              propertyId,
              ratePerMarla: num(f.ratePerMarla),
              totalAmount: num(f.totalAmount),
              downPayment: num(f.downPayment),
              parkFaceCharges: num(f.parkFaceCharges),
              cornerCharges: num(f.cornerCharges),
              bookingDate: day(f.bookingDate),
              possessionDate: day(f.possessionDate),
              priceIsAgreed: f.priceIsAgreed,
              totalPaid: num(s.totalPaid),
              pendingAmount: num(s.pendingAmount),
          }
        : undefined;

const toInstallmentPlan = (propertyId: string, plan: ApiInstallmentPlan | null, s: ApiSummary): InstallmentPlan | undefined =>
    plan
        ? {
              id: plan.id,
              propertyId,
              installmentType: plan.installmentType,
              planYears: plan.planYears,
              planStartDate: day(plan.planStartDate)!,
              totalInstallments: plan.totalInstallments,
              installmentAmount: num(plan.installmentAmount),
              paidInstallments: s.paidInstallments ?? 0,
              pendingInstallments: s.pendingInstallments ?? plan.totalInstallments,
              nextDueDate: s.nextDue?.date,
              nextDueAmount: s.nextDue ? num(s.nextDue.amount) : undefined,
          }
        : undefined;

const toPlot = (p: ApiPropertyBase) => ({
    id: p.id,
    number: p.number,
    size: p.size,
    block: p.block,
    street: p.street,
    status: p.status,
    dimensions: { width: num(p.widthFt), length: num(p.lengthFt) },
    isParkFace: p.isParkFace,
    isCorner: p.isCorner,
    isFortyFeet: p.isFortyFeet,
    projectId: p.projectId,
});

/** List rows only carry the owner's name/phone and the total price. */
export const fromListItem = (p: ApiPropertyListItem): PropertyDetail => ({
    ...toPlot(p),
    owner: p.owner ? ({ ...p.owner, title: '' } as unknown as Person) : undefined,
    payments: [],
    documents: [],
    notes: [],
    financialData: p.financials
        ? { propertyId: p.id, totalAmount: num(p.financials.totalAmount), ratePerMarla: 0, downPayment: 0 }
        : undefined,
});

export const fromDetail = (p: ApiPropertyDetail): PropertyDetail => ({
    ...toPlot(p),
    ownership: p.ownership
        ? { id: p.ownership.id, propertyId: p.id, personId: p.ownership.personId, registeredAt: day(p.ownership.registeredAt)! }
        : undefined,
    owner: p.owner ? toPerson(p.owner) : undefined,
    nominee:
        p.nominee && p.nomineePerson && p.ownership
            ? {
                  id: p.nominee.id,
                  propertyId: p.id,
                  ownerPersonId: p.ownership.personId,
                  nomineePersonId: p.nomineePerson.id,
                  nomineeRelation: p.nominee.relation,
                  nomineeRelationName: p.nominee.relationName,
                  createdAt: day(p.nominee.createdAt)!,
              }
            : undefined,
    nomineePerson: p.nomineePerson ? toPerson(p.nomineePerson) : undefined,
    payments: p.payments.map(toPayment),
    documents: (p.documents ?? []).map((d) => ({ ...d, uploadedAt: day(d.uploadedAt)! })),
    notes: (p.notes ?? []).map((n) => ({ ...n, createdAt: formatDateTime(n.createdAt) })),
    installmentPlan: toInstallmentPlan(p.id, p.installmentPlan, p.summary),
    financialData: toFinancialData(p.id, p.financials, p.summary),
    schedule: p.summary.schedule,
    transfers: p.transfers,
    cancellations: p.cancellations,
});

export const fromPortfolioItem = (p: ApiPortfolioItem): PropertyDetail => ({
    ...toPlot(p),
    owner: p.owner ? toPerson(p.owner) : undefined,
    payments: p.payments.map(toPayment),
    documents: [],
    notes: [],
    installmentPlan: toInstallmentPlan(p.id, p.installmentPlan, p.summary),
    financialData: toFinancialData(p.id, p.financials, p.summary),
});
