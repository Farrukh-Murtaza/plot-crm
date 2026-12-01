import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../components/ui/Button';
import type { Person } from '../types/types';
import { emptyPerson } from '../utils/person';
import { PersonFields } from './PersonFields';

interface CustomerFormProps {
    /** Omit to create a new customer. */
    initialData?: Person;
    onSave: (data: Person) => void;
    onCancel: () => void;
    /** Return a message to block the save (e.g. duplicate CNIC). */
    validate?: (data: Person) => string | null;
    isLoading?: boolean;
    /** Error from the server, e.g. a duplicate CNIC. */
    serverError?: string | null;
}

export const CustomerForm: React.FC<CustomerFormProps> = ({
    initialData,
    onSave,
    onCancel,
    validate,
    isLoading = false,
    serverError,
}) => {
    const [formData, setFormData] = useState<Person>(initialData ?? emptyPerson());
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        const cleaned: Person = {
            ...formData,
            name: formData.name.trim(),
            fatherHusbandName: formData.fatherHusbandName.trim(),
            address: formData.address.trim(),
            customOccupation: formData.occupation === 'Other' ? formData.customOccupation?.trim() : '',
        };

        const validationError = validate?.(cleaned) ?? null;
        if (validationError) {
            setError(validationError);
            return;
        }

        setError(null);
        onSave(cleaned);
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <PersonFields
                value={formData}
                onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
                showStatus
            />

            {(error || serverError) && <p className="text-sm text-danger whitespace-pre-line">{error || serverError}</p>}

            <div className="flex gap-3">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">
                    Cancel
                </Button>
                <Button type="submit" loading={isLoading} className="flex-1">
                    <Save size={18} className="mr-2" />
                    {initialData ? 'Save Customer' : 'Add Customer'}
                </Button>
            </div>
        </form>
    );
};
