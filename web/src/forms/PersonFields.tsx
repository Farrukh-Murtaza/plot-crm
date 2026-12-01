import React from 'react';
import { CNICTextField, PhoneTextField, Select, Textarea, TextField } from '../components/ui';
import { CNIC_FATHER_HUSBAND, OCCUPATIONS, TITLES } from '../constants/contact';
import { CUSTOMER_STATUS_OPTIONS } from '../constants/customer';
import type { Person } from '../types/types';

/**
 * The one place that renders the fields of a Person.
 *
 * Used by EditOwnerForm, CustomerForm and the Buyer step of EditPropertyForm so
 * the three of them can no longer drift apart. The parent owns the state and
 * receives a *patch*, so there is no `name`-string juggling (that is what broke
 * the nominee inputs before).
 */
export interface PersonFieldsProps {
    value: Person;
    onChange: (patch: Partial<Person>) => void;
    /** Show the Active / Inactive select (Customers page). */
    showStatus?: boolean;
    emailRequired?: boolean;
    emailPlaceholder?: string;
}

const FATHER_HUSBAND_OPTIONS = CNIC_FATHER_HUSBAND.map((v) => ({
    value: v,
    label: v === 'father' ? 'Father' : 'Husband',
}));

export const PersonFields: React.FC<PersonFieldsProps> = ({
    value,
    onChange,
    showStatus = false,
    emailRequired = false,
    emailPlaceholder = 'name@example.com',
}) => {
    const relationLabel = value.fatherHusband === 'husband' ? 'Husband' : 'Father';
    const whatsappSame = value.phone !== '' && value.whatsapp === value.phone;

    return (
        <div className="space-y-6">
            {/* Basic Information */}
            <div className="border-b border-border pb-6">
                <h3 className="text-md font-semibold text-foreground mb-4">Basic Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                        label="Title"
                        name="title"
                        value={value.title}
                        options={TITLES.map((t) => ({ value: t, label: t }))}
                        onChange={(e) => onChange({ title: e.target.value as Person['title'] })}
                        required
                    />
                    <TextField
                        label="Full Name"
                        name="name"
                        type="text"
                        value={value.name}
                        onChange={(e) => onChange({ name: e.target.value })}
                        required
                    />
                    <Select
                        label="Father / Husband"
                        name="fatherHusband"
                        value={value.fatherHusband}
                        options={FATHER_HUSBAND_OPTIONS}
                        onChange={(e) =>
                            onChange({ fatherHusband: e.target.value as Person['fatherHusband'] })
                        }
                        required
                    />
                    <TextField
                        label={`${relationLabel} Name`}
                        name="fatherHusbandName"
                        type="text"
                        value={value.fatherHusbandName}
                        onChange={(e) => onChange({ fatherHusbandName: e.target.value })}
                        placeholder={`Enter ${relationLabel.toLowerCase()} name`}
                        required
                    />
                    {showStatus && (
                        <Select
                            label="Status"
                            name="status"
                            value={value.status ?? 'active'}
                            options={CUSTOMER_STATUS_OPTIONS}
                            onChange={(e) =>
                                onChange({ status: e.target.value as NonNullable<Person['status']> })
                            }
                        />
                    )}
                </div>
            </div>

            {/* Contact Information */}
            <div className="border-b border-border pb-6">
                <h3 className="text-md font-semibold text-foreground mb-4">Contact Information</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <TextField
                        label="Email"
                        name="email"
                        type="email"
                        value={value.email ?? ''}
                        onChange={(e) => onChange({ email: e.target.value })}
                        placeholder={emailPlaceholder}
                        required={emailRequired}
                    />
                    <CNICTextField
                        label="CNIC"
                        name="cnic"
                        value={value.cnic}
                        onChange={(e) => onChange({ cnic: e.target.value })}
                        required
                    />
                    <PhoneTextField
                        label="Mobile Number"
                        name="phone"
                        value={value.phone}
                        onChange={(e) =>
                            onChange({
                                phone: e.target.value,
                                // keep WhatsApp in sync while "same as phone" is ticked
                                ...(whatsappSame ? { whatsapp: e.target.value } : {}),
                            })
                        }
                        required
                    />
                    <div>
                        <PhoneTextField
                            label="WhatsApp Number"
                            name="whatsapp"
                            value={value.whatsapp}
                            onChange={(e) => onChange({ whatsapp: e.target.value })}
                            required
                        />
                        <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                            <input
                                type="checkbox"
                                checked={whatsappSame}
                                onChange={(e) => onChange({ whatsapp: e.target.checked ? value.phone : '' })}
                                className="w-4 h-4 text-primary border-border rounded"
                            />
                            Same as mobile number
                        </label>
                    </div>
                </div>
            </div>

            {/* Occupation & Address */}
            <div>
                <h3 className="text-md font-semibold text-foreground mb-4">Occupation & Address</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Select
                        label="Occupation"
                        name="occupation"
                        value={value.occupation}
                        options={OCCUPATIONS.map((o) => ({ value: o, label: o }))}
                        onChange={(e) => onChange({ occupation: e.target.value as Person['occupation'] })}
                    />
                    {value.occupation === 'Other' && (
                        <TextField
                            label="Custom Occupation"
                            name="customOccupation"
                            value={value.customOccupation ?? ''}
                            onChange={(e) => onChange({ customOccupation: e.target.value })}
                            placeholder="Enter occupation"
                            required
                        />
                    )}
                    <div className="md:col-span-2">
                        <Textarea
                            label="Address"
                            name="address"
                            value={value.address}
                            onChange={(e) => onChange({ address: e.target.value })}
                            rows={2}
                            placeholder="Enter complete address"
                            required
                        />
                    </div>
                </div>
            </div>
        </div>
    );
};
