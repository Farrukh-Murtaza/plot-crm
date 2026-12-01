import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Button, Select, TextField } from '../../components/ui';
import { REPORT_TYPES, type ReportType } from '../../constants/report';
import { STATUS_OPTIONS } from '../../constants/property';
import type { SavedReport } from '../../types/types';

type ReportDraft = Omit<SavedReport, 'id' | 'createdAt'> & Partial<Pick<SavedReport, 'id' | 'createdAt'>>;

interface ReportFormProps {
    /** Omit to create a new report. */
    initialData?: SavedReport;
    onSave: (data: ReportDraft) => void;
    onCancel: () => void;
}

export const ReportForm: React.FC<ReportFormProps> = ({ initialData, onSave, onCancel }) => {
    const [formData, setFormData] = useState<ReportDraft>(
        initialData ?? { name: '', type: 'payments', propertyStatus: 'all' }
    );
    const [error, setError] = useState<string | null>(null);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.name.trim()) {
            setError('Give the report a name.');
            return;
        }
        if (formData.from && formData.to && formData.from > formData.to) {
            setError('"From" date must be on or before "To" date.');
            return;
        }

        setError(null);
        onSave({
            ...formData,
            name: formData.name.trim(),
            // only keep the filters the chosen type actually uses
            from: formData.type === 'payments' ? formData.from || undefined : undefined,
            to: formData.type === 'payments' ? formData.to || undefined : undefined,
            propertyStatus: formData.type === 'inventory' ? formData.propertyStatus : undefined,
        });
    };

    const description = REPORT_TYPES.find((t) => t.value === formData.type)?.description;

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <TextField
                label="Report Name"
                name="name"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Payments – November"
                required
            />

            <div>
                <Select
                    label="Report Type"
                    name="type"
                    value={formData.type}
                    options={REPORT_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    onChange={(e) => setFormData((prev) => ({ ...prev, type: e.target.value as ReportType }))}
                />
                {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
            </div>

            {formData.type === 'payments' && (
                <div className="grid grid-cols-2 gap-4">
                    <TextField
                        label="From"
                        type="date"
                        name="from"
                        value={formData.from ?? ''}
                        onChange={(e) => setFormData((prev) => ({ ...prev, from: e.target.value }))}
                    />
                    <TextField
                        label="To"
                        type="date"
                        name="to"
                        value={formData.to ?? ''}
                        onChange={(e) => setFormData((prev) => ({ ...prev, to: e.target.value }))}
                    />
                </div>
            )}

            {formData.type === 'inventory' && (
                <Select
                    label="Property Status"
                    name="propertyStatus"
                    value={formData.propertyStatus ?? 'all'}
                    options={STATUS_OPTIONS}
                    onChange={(e) =>
                        setFormData((prev) => ({ ...prev, propertyStatus: e.target.value as SavedReport['propertyStatus'] }))
                    }
                />
            )}

            {error && <p className="text-sm text-danger">{error}</p>}

            <div className="flex gap-3">
                <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">
                    Cancel
                </Button>
                <Button type="submit" className="flex-1">
                    <Save size={18} className="mr-2" />
                    {initialData ? 'Save Report' : 'Create Report'}
                </Button>
            </div>
        </form>
    );
};
