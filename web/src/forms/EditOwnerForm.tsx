import React, { useState } from 'react';
import { Save, Plus, Trash2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui';
import type { OwnerEditData, Person } from '../types/types';
import { emptyNominee } from '../utils/person';
import { PersonFields } from './PersonFields';
import { NomineeFields } from './NomineeFields';

interface EditOwnerFormProps {
    initialData: OwnerEditData;
    onSave: (data: OwnerEditData) => void;
    onCancel: () => void;
    isLoading?: boolean;
}

export const EditOwnerForm: React.FC<EditOwnerFormProps> = ({
    initialData,
    onSave,
    onCancel,
    isLoading = false,
}) => {
    const [formData, setFormData] = useState<OwnerEditData>(initialData);

    const handleOwnerChange = (patch: Partial<Person>) =>
        setFormData((prev) => ({ ...prev, owner: { ...prev.owner, ...patch } }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        onSave({
            ...formData,
            owner: {
                ...formData.owner,
                customOccupation: formData.owner.occupation === 'Other' ? formData.owner.customOccupation : '',
            },
        });
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-6">
            <PersonFields
                value={formData.owner}
                onChange={handleOwnerChange}
                emailRequired
                emailPlaceholder="owner@example.com"
            />

            <TextField
                label="Join Date"
                type="date"
                name="registeredAt"
                value={formData.registeredAt ?? ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, registeredAt: e.target.value }))}
            />

            {/* Nominee */}
            <div className="pb-6">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-foreground">Nominee Information</h3>
                    {!formData.nominee ? (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() =>
                                setFormData((prev) => ({ ...prev, nominee: emptyNominee(prev.owner.name) }))
                            }
                            className="flex items-center gap-1"
                        >
                            <Plus size={14} />
                            Add Nominee
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={() => setFormData((prev) => ({ ...prev, nominee: null }))}
                            className="flex items-center gap-1 text-danger hover:text-danger"
                        >
                            <Trash2 size={14} />
                            Remove Nominee
                        </Button>
                    )}
                </div>

                {formData.nominee && (
                    <div className="p-4 bg-surface rounded-lg border border-border">
                        <NomineeFields
                            value={formData.nominee}
                            onChange={(nominee) => setFormData((prev) => ({ ...prev, nominee }))}
                        />
                    </div>
                )}
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">
                    Cancel
                </Button>
                <Button type="submit" loading={isLoading} className="flex-1">
                    <Save size={18} className="mr-2" />
                    Save Owner
                </Button>
            </div>
        </form>
    );
};
