import React, { useState, useMemo } from 'react';
import { Save, CheckCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { Select } from '../components/ui/Select';
import { addMonthsISO, FREQUENCY_MONTHS, type InstallmentFrequency } from '../utils/installments';
import { formatCurrency } from '../utils/helper';
import { emptyNominee, emptyPerson, nomineeToPerson } from '../utils/person';
import { getSettings } from '../data/settings';
import type {
    InstallmentPlan,
    NomineeDraft,
    Payment,
    Person,
    Property,
    PropertyDetail,
    PropertyFinancialData,
} from '../types/types';
import { PersonFields } from './PersonFields';
import { NomineeFields } from './NomineeFields';

const FREQUENCY_OPTIONS = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'quarterly', label: 'Every 3 Months' },
    { value: 'semiannual', label: 'Every 6 Months' },
    { value: 'yearly', label: 'Yearly' },
] as const;

/**
 * Flat, form-friendly view of a PropertyDetail. The storage model keeps these
 * values on Ownership / Nominee / FinancialData / InstallmentPlan; this form
 * edits them together and splits them again on submit.
 */
type PropertyFormState = Property & {
    ratePerMarla: number;
    downPayment: number;
    parkFaceCharges: number;
    cornerCharges: number;
    installmentType: InstallmentFrequency;
    planYears: number;
    planStartDate: string;
    owner: Person;
    nominee: NomineeDraft | null;
};

interface EditPropertyFormProps {
    initialData: PropertyDetail;
    onSave: (data: PropertyDetail) => void;
    onCancel: () => void;
    isLoading?: boolean;
    /** 'edit' = update an already-booked property. 'book' = first-time booking, adds the Buyer + Nominee step. */
    mode?: 'edit' | 'book';
}

const ReadOnlyField: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
    <div>
        <label className="block text-sm font-medium text-foreground dark:text-white mb-1">
            {label}
        </label>
        <div className="w-full px-3 py-2 bg-muted border border-border rounded-lg text-foreground">
            {value}
        </div>
    </div>
);

const StepIndicator: React.FC<{ steps: string[]; current: number }> = ({ steps, current }) => (
    <div className="flex items-center gap-2 mb-6">
        {steps.map((label, i) => (
            <React.Fragment key={label}>
                <div className="flex items-center gap-2">
                    <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0
                            ${i < current ? 'bg-success text-white'
                                : i === current ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted text-muted-foreground'}`}
                    >
                        {i < current ? '✓' : i + 1}
                    </div>
                    <span className={`text-sm hidden sm:inline ${i === current ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                        {label}
                    </span>
                </div>
                {i < steps.length - 1 && <div className="flex-1 h-px bg-border" />}
            </React.Fragment>
        ))}
    </div>
);

export const EditPropertyForm: React.FC<EditPropertyFormProps> = ({
    initialData,
    onSave,
    onCancel,
    isLoading = false,
    mode = 'edit',
}) => {
    const isBooking = mode === 'book';

    const steps = isBooking
        ? ['Buyer Details', 'Pricing & Features', 'Installment Plan']
        : ['Pricing & Features', 'Installment Plan'];

    const [step, setStep] = useState(0);
    const isFirstStep = step === 0;
    const isLastStep = step === steps.length - 1;

    const [formData, setFormData] = useState<PropertyFormState>(() => {
        const settings = getSettings();
        const finance = initialData.financialData;
        const plan = initialData.installmentPlan;

        return {
            ...initialData,
            ratePerMarla: finance?.ratePerMarla || settings.defaultRatePerMarla,
            downPayment: Number(finance?.downPayment) || 0,
            parkFaceCharges: Number(finance?.parkFaceCharges) || (initialData.isParkFace ? settings.defaultParkFacePremium : 0),
            cornerCharges: Number(finance?.cornerCharges) || (initialData.isCorner ? settings.defaultCornerPremium : 0),
            installmentType: plan?.installmentType ?? settings.defaultInstallmentType,
            planYears: Number(plan?.planYears) || settings.defaultPlanYears,
            planStartDate: plan?.planStartDate || new Date().toISOString().slice(0, 10),
            owner: initialData.owner ?? emptyPerson(),
            nominee: initialData.nomineePerson && initialData.nominee
                ? {
                    person: initialData.nomineePerson,
                    relation: initialData.nominee.nomineeRelation,
                    relationName: initialData.nominee.nomineeRelationName,
                }
                : null,
        };
    });

    const [error, setError] = useState<string | null>(null);

    // ---------- Property field handlers ----------
    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value, type } = e.target;
        if (type === 'number') {
            const n = parseFloat(value);
            setFormData(prev => ({ ...prev, [name]: isNaN(n) ? 0 : n }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleFrequencyChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
        const value = e.target.value as InstallmentFrequency;
        setFormData(prev => ({ ...prev, installmentType: value }));
    };

    // ---------- Buyer / nominee handlers ----------
    const handleOwnerChange = (patch: Partial<Person>) =>
        setFormData(prev => ({ ...prev, owner: { ...prev.owner, ...patch } }));

    // ---------- Pricing calculation ----------
    const newMarlaRate = useMemo(() => {
        const rate = Number(formData.ratePerMarla) || 0;
        const cornerPct = formData.isCorner ? (Number(formData.cornerCharges) || 0) : 0;
        const parkPct = formData.isParkFace ? (Number(formData.parkFaceCharges) || 0) : 0;
        return rate + rate * (cornerPct / 100) + rate * (parkPct / 100);
    }, [formData.ratePerMarla, formData.isCorner, formData.cornerCharges, formData.isParkFace, formData.parkFaceCharges]);

    const totalAmount = useMemo(() => (Number(formData.size) || 0) * newMarlaRate, [newMarlaRate, formData.size]);

    // ---------- Installment plan calculation ----------
    const frequencyMonths = FREQUENCY_MONTHS[formData.installmentType];

    const remainingAmount = useMemo(
        () => Math.max(totalAmount - (Number(formData.downPayment) || 0), 0),
        [totalAmount, formData.downPayment]
    );

    const totalInstallments = useMemo(
        () => Math.max(Math.round((Number(formData.planYears) || 0) * (12 / frequencyMonths)), 0),
        [formData.planYears, frequencyMonths]
    );

    const installmentAmount = totalInstallments > 0 ? remainingAmount / totalInstallments : 0;

    const paidInstallments = isBooking ? 0 : (initialData.installmentPlan?.paidInstallments ?? 0);

    const pendingInstallments = Math.max(totalInstallments - paidInstallments, 0);

    const nextDue = useMemo(() => {
        if (paidInstallments >= totalInstallments || totalInstallments <= 0) return undefined;
        const nextIndex = paidInstallments + 1;
        const isLast = nextIndex === totalInstallments;
        const amount = isLast
            ? Math.round(remainingAmount - installmentAmount * (totalInstallments - 1))
            : Math.round(installmentAmount);
        const date = addMonthsISO(formData.planStartDate, frequencyMonths * nextIndex);
        if (!date) return undefined;
        return { date, amount };
    },
        [
            paidInstallments,
            totalInstallments,
            remainingAmount,
            installmentAmount,
            formData.planStartDate,
            frequencyMonths
        ]);

    // ---------- Step navigation ----------
    const currentStepLabel = steps[step];

    const validateStep = (): string | null => {
        if (currentStepLabel === 'Buyer Details') {
            if (!formData.owner.name.trim() || !formData.owner.phone.trim()) {
                return 'Owner name and phone are required to continue.';
            }
        }
        if (currentStepLabel === 'Installment Plan') {
            if (!formData.planStartDate) return 'Plan start date is required.';
        }
        return null;
    };

    const handleNext = () => {
        const validationError = validateStep();
        if (validationError) {
            setError(validationError);
            return;
        }
        setError(null);
        setStep(prev => Math.min(prev + 1, steps.length - 1));
    };

    const handleBack = () => {
        setError(null);
        setStep(prev => Math.max(prev - 1, 0));
    };

    // ---------- Submit (only fires from the last step) ----------
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!isLastStep) return; // safety net; Next button is type="button" so this shouldn't trigger early

        const validationError = validateStep();
        if (validationError) {
            setError(validationError);
            return;
        }
        setError(null);

        const today = new Date().toISOString().slice(0, 10);

        // People: a new buyer / nominee gets an id here so ownership can point at it.
        const owner: Person | undefined = isBooking
            ? { ...formData.owner, id: formData.owner.id ?? crypto.randomUUID() }
            : initialData.owner;

        const nomineeDraft = isBooking ? formData.nominee : null;
        const nomineePerson: Person | undefined = nomineeDraft?.person.name.trim()
            ? { ...nomineeToPerson(nomineeDraft), id: nomineeDraft.person.id ?? crypto.randomUUID() }
            : isBooking ? undefined : initialData.nomineePerson;

        const totalPaid = isBooking ? formData.downPayment : (initialData.financialData?.totalPaid ?? 0);

        const financialData: PropertyFinancialData = {
            ...initialData.financialData,
            propertyId: initialData.id,
            ratePerMarla: formData.ratePerMarla,
            totalAmount,
            downPayment: formData.downPayment,
            parkFaceCharges: formData.parkFaceCharges,
            cornerCharges: formData.cornerCharges,
            bookingDate: isBooking ? today : initialData.financialData?.bookingDate,
            totalPaid,
            pendingAmount: Math.max(totalAmount - totalPaid, 0),
        };

        const installmentPlan: InstallmentPlan = {
            id: initialData.installmentPlan?.id ?? crypto.randomUUID(),
            propertyId: initialData.id,
            installmentType: formData.installmentType,
            planYears: formData.planYears,
            planStartDate: formData.planStartDate,
            totalInstallments,
            paidInstallments,
            pendingInstallments,
            installmentAmount,
            nextDueDate: nextDue?.date,
            nextDueAmount: nextDue?.amount,
        };

        const bookingPayment: Payment[] = isBooking && formData.downPayment > 0
            ? [{
                id: crypto.randomUUID(),
                propertyId: initialData.id,
                date: today,
                description: 'Booking / Down Payment',
                receiptNo: '',
                amount: formData.downPayment,
                type: 'booking',
                status: 'paid',
                method: 'cash',
                notes: '',
            }]
            : [];

        onSave({
            ...initialData,
            status: isBooking ? 'reserved' : initialData.status,
            owner,
            ownership: isBooking && owner
                ? { id: crypto.randomUUID(), propertyId: initialData.id, personId: owner.id!, registeredAt: today }
                : initialData.ownership,
            nomineePerson,
            nominee: isBooking
                ? nomineeDraft && nomineePerson
                    ? {
                        id: crypto.randomUUID(),
                        propertyId: initialData.id,
                        ownerPersonId: owner!.id!,
                        nomineePersonId: nomineePerson.id!,
                        nomineeRelation: nomineeDraft.relation,
                        nomineeRelationName: nomineeDraft.relationName,
                        createdAt: today,
                    }
                    : undefined
                : initialData.nominee,
            payments: [...initialData.payments, ...bookingPayment],
            financialData,
            installmentPlan,
        });
    };

    const cornerPct = formData.isCorner ? Number(formData.cornerCharges) || 0 : 0;
    const parkPct = formData.isParkFace ? Number(formData.parkFaceCharges) || 0 : 0;
    const totalPremiumPercent = cornerPct + parkPct;
    const hasPremium = totalPremiumPercent > 0;

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            {/* Property summary - pinned context on every step */}
            <div className="grid grid-cols-4 gap-2 p-3 bg-muted rounded-lg text-sm">
                <div><span className="text-muted-foreground">Number:</span> <span className="font-medium">{formData.number}</span></div>
                <div><span className="text-muted-foreground">Size:</span> <span className="font-medium">{formData.size} Marla</span></div>
                <div><span className="text-muted-foreground">Block:</span> <span className="font-medium">{formData.block}</span></div>
                <div><span className="text-muted-foreground">Street:</span> <span className="font-medium">{formData.street}</span></div>
            </div>

            <StepIndicator steps={steps} current={step} />

            {/* ---------------- Step: Buyer Details (booking only) ---------------- */}
            {currentStepLabel === 'Buyer Details' && (
                <div className="space-y-6">
                    <PersonFields value={formData.owner} onChange={handleOwnerChange} />

                    <div>
                        <div className="flex items-center justify-between mb-3">
                            <h4 className="text-sm font-semibold text-foreground">Nominee Details</h4>
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() =>
                                    setFormData(prev => ({
                                        ...prev,
                                        nominee: prev.nominee ? null : emptyNominee(prev.owner.name),
                                    }))
                                }
                            >
                                {formData.nominee ? 'Remove Nominee' : 'Add Nominee'}
                            </Button>
                        </div>
                        {formData.nominee && (
                            <NomineeFields
                                value={formData.nominee}
                                onChange={(nominee) => setFormData(prev => ({ ...prev, nominee }))}
                            />
                        )}
                    </div>
                </div>
            )}

            {/* ---------------- Step: Pricing & Features ---------------- */}
            {currentStepLabel === 'Pricing & Features' && (
                <div className="space-y-6">
                    <div>
                        <h3 className="text-sm font-semibold text-foreground dark:text-white mb-4">Pricing Details</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <TextField
                                    label="Rate per Marla (PKR)"
                                    name="ratePerMarla"
                                    value={formData.ratePerMarla}
                                    onChange={handleTextChange}
                                    type="number"
                                    required
                                />
                                {hasPremium && (
                                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-medium text-foreground dark:text-white">
                                            New Marla Rate:
                                        </span>
                                        <span className="text-sm font-bold text-success">
                                            {formatCurrency(newMarlaRate)}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            (+{totalPremiumPercent}%)
                                        </span>
                                    </div>
                                )}
                            </div>
                            <ReadOnlyField label="Total Amount (Calculated)" value={formatCurrency(totalAmount)} />
                        </div>
                    </div>

                    <div>
                        <h3 className="text-sm font-semibold text-foreground dark:text-white mb-4">Premium Features</h3>
                        <div className="space-y-4">
                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="isCorner"
                                        checked={formData.isCorner}
                                        disabled
                                        className="w-4 h-4 text-primary border-border rounded opacity-60 cursor-not-allowed"
                                    />
                                    <label htmlFor="isCorner" className="text-sm font-medium text-foreground dark:text-white">
                                        Corner Property
                                    </label>
                                </div>
                                {formData.isCorner && (
                                    <div className="ml-6 max-w-xs">
                                        <TextField
                                            label="Corner Premium (%)"
                                            name="cornerCharges"
                                            value={(formData.cornerCharges ?? 0).toString()}
                                            onChange={handleTextChange}
                                            type="number"
                                            placeholder="0"
                                            helperText="Additional percentage for corner property"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="isParkFace"
                                        checked={formData.isParkFace}
                                        disabled
                                        className="w-4 h-4 text-primary border-border rounded opacity-60 cursor-not-allowed"
                                    />
                                    <label htmlFor="isParkFace" className="text-sm font-medium text-foreground dark:text-white">
                                        Park Face Property
                                    </label>
                                </div>
                                {formData.isParkFace && (
                                    <div className="ml-6 max-w-xs">
                                        <TextField
                                            label="Park Face Premium (%)"
                                            name="parkFaceCharges"
                                            value={formData.parkFaceCharges ?? ''}
                                            onChange={handleTextChange}
                                            type="number"
                                            placeholder="0"
                                            helperText="Additional percentage for park-facing property"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ---------------- Step: Installment Plan ---------------- */}
            {currentStepLabel === 'Installment Plan' && (
                <div>
                    <h3 className="text-sm font-semibold text-foreground dark:text-white mb-4">Installment Plan</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <TextField
                            label="Down Payment (PKR)"
                            name="downPayment"
                            value={formData.downPayment.toString()}
                            onChange={handleTextChange}
                            type="number"
                            placeholder="0"
                            helperText="Optional. Deducted before splitting into installments."
                        />
                        <Select
                            label="Installment Frequency"
                            name="installmentFrequency"
                            value={formData.installmentType}
                            onChange={handleFrequencyChange}
                            options={FREQUENCY_OPTIONS}
                            placeholder=""
                        />
                        <TextField
                            label="Plan Duration (Years)"
                            name="planYears"
                            value={formData.planYears.toString()}
                            onChange={handleTextChange}
                            type="number"
                            placeholder="1"
                        />
                        <TextField
                            label="Plan Start Date"
                            name="planStartDate"
                            value={formData.planStartDate}
                            onChange={handleTextChange}
                            type="date"
                            required
                        />
                    </div>

                    {totalInstallments > 0 && (
                        <div className="mt-3 space-y-1 text-sm">
                            <div className="flex flex-wrap items-center gap-4">
                                <span className="text-foreground dark:text-white">
                                    <span className="font-medium">{totalInstallments}</span> installments of{' '}
                                    <span className="font-bold text-success">{formatCurrency(installmentAmount)}</span>
                                </span>
                                {!isBooking && (
                                    <span className="text-xs text-muted-foreground">
                                        {paidInstallments} paid · {pendingInstallments} pending
                                    </span>
                                )}
                            </div>
                            {nextDue && (
                                <div className="text-xs text-muted-foreground">
                                    {isBooking ? 'First installment due' : 'Next due'}: {nextDue.date} — {formatCurrency(nextDue.amount)}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {error && <p className="text-sm text-danger">{error}</p>}

            {/* Actions */}
            <div className="flex gap-3 pt-4 border-t border-border">
                <Button
                    type="button"
                    variant="secondary"
                    onClick={isFirstStep ? onCancel : handleBack}
                    className="flex-1"
                >
                    {isFirstStep ? 'Cancel' : (<><ChevronLeft size={18} className="mr-1" />Back</>)}
                </Button>

                {isLastStep ? (
                    <Button key="submit" type="submit" loading={isLoading} className="flex-1">
                        {isBooking ? <CheckCircle size={18} className="mr-2" /> : <Save size={18} className="mr-2" />}
                        {isBooking ? 'Confirm Booking' : 'Save Changes'}
                    </Button>
                ) : (
                    <Button key="next" type="button" onClick={handleNext} className="flex-1">
                        Next
                        <ChevronRight size={18} className="ml-1" />
                    </Button>
                )}
            </div>
        </form>
    );
};