import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField } from '../../components/ui';
import { DEFAULT_SETTINGS, getSettings, loadSettings, resetSettings, saveSettings, useSettings } from '../../data/settings';
import type { AppSettings } from '../../types/types';
import { errorMessage } from '../../api/client';

const FREQUENCY_OPTIONS = [
    { value: 'monthly', label: 'Monthly' },
    { value: 'quarterly', label: 'Every 3 Months' },
    { value: 'semiannual', label: 'Every 6 Months' },
    { value: 'yearly', label: 'Yearly' },
];

const validate = (s: AppSettings): string | null => {
    if (!s.companyName.trim()) return 'Company name is required.';
    if (!s.receiptPrefix.trim()) return 'Receipt prefix is required.';
    if (s.defaultRatePerMarla < 0) return 'Rate per Marla cannot be negative.';
    for (const pct of [s.defaultCornerPremium, s.defaultParkFacePremium]) {
        if (pct < 0 || pct > 100) return 'Premiums must be between 0 and 100%.';
    }
    if (s.defaultPlanYears < 1) return 'Default plan duration must be at least 1 year.';
    if (s.duesRatePerMarla < 0) return 'The dues rate cannot be negative.';
    if (!Number.isInteger(s.duesDueDay) || s.duesDueDay < 1 || s.duesDueDay > 28) return 'The dues due day must be between 1 and 28.';
    return null;
};

type Confirm = 'defaults' | null;

export const Settings = () => {
    const saved = useSettings();
    const [draft, setDraft] = useState<AppSettings>(saved);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<Confirm>(null);
    const [saving, setSaving] = useState(false);

    // Show what the server has now, not this browser's last copy, unless the user has already started editing.
    const edited = useRef(false);
    useEffect(() => {
        loadSettings()
            .then(() => { if (!edited.current) setDraft(getSettings()); })
            .catch((err) => setError(`Couldn't load the saved settings: ${errorMessage(err)}`));
    }, []);

    const isDirty = JSON.stringify(draft) !== JSON.stringify(saved);

    const text = (key: keyof AppSettings) => ({
        name: key,
        value: String(draft[key]),
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            edited.current = true;
            setNotice(null);
            setDraft((prev) => ({ ...prev, [key]: e.target.value }));
        },
    });

    const number = (key: keyof AppSettings) => ({
        name: key,
        type: 'number' as const,
        value: String(draft[key]),
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            const n = parseFloat(e.target.value);
            edited.current = true;
            setNotice(null);
            setDraft((prev) => ({ ...prev, [key]: isNaN(n) ? 0 : n }));
        },
    });

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        const validationError = validate(draft);
        if (validationError) {
            setError(validationError);
            setNotice(null);
            return;
        }

        setSaving(true);
        try {
            await saveSettings({
                ...draft,
                companyName: draft.companyName.trim(),
                receiptPrefix: draft.receiptPrefix.trim(),
            });
            setError(null);
            setNotice('Settings saved.');
        } catch (err) {
            setError(errorMessage(err));
            setNotice(null);
        } finally {
            setSaving(false);
        }
    };

    const handleConfirm = async () => {
        setConfirm(null);
        setSaving(true);
        try {
            await resetSettings();
            setDraft(DEFAULT_SETTINGS);
            setNotice('Settings reset to defaults.');
            setError(null);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <DashboardLayout title="Settings" icon={SettingsIcon}>
            <div className="mb-6">
                <p className="text-sm text-muted-foreground">Company details (shown on receipts) and the defaults used in the booking form. Saved for everyone in the office.</p>
            </div>

            <form onSubmit={handleSubmit} className="max-w-3xl space-y-6">
                <Card className="p-6">
                    <h2 className="mb-4 text-lg font-semibold text-foreground">Company Profile</h2>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextField label="Company Name" required {...text('companyName')} />
                        <TextField label="Phone" {...text('companyPhone')} />
                        <TextField label="Email" type="email" {...text('companyEmail')} />
                        <TextField label="Address" {...text('companyAddress')} />
                    </div>
                </Card>

                <Card className="p-6">
                    <h2 className="mb-1 text-lg font-semibold text-foreground">Pricing Defaults</h2>
                    <p className="mb-4 text-sm text-muted-foreground">Pre-filled when you book or edit a plot. You can still change them per plot.</p>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <TextField label="Rate per Marla (PKR)" {...number('defaultRatePerMarla')} />
                        <TextField label="Corner Premium (%)" {...number('defaultCornerPremium')} />
                        <TextField label="Park Face Premium (%)" {...number('defaultParkFacePremium')} />
                    </div>
                </Card>

                <Card className="p-6">
                    <h2 className="mb-4 text-lg font-semibold text-foreground">Installment Defaults</h2>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Select
                            label="Frequency"
                            name="defaultInstallmentType"
                            value={draft.defaultInstallmentType}
                            options={FREQUENCY_OPTIONS}
                            onChange={(e) => {
                                setNotice(null);
                                edited.current = true;
                                setDraft((prev) => ({ ...prev, defaultInstallmentType: e.target.value as AppSettings['defaultInstallmentType'] }));
                            }}
                            placeholder=""
                        />
                        <TextField label="Plan Duration (Years)" {...number('defaultPlanYears')} />
                    </div>
                </Card>

                <Card className="p-6">
                    <h2 className="mb-1 text-lg font-semibold text-foreground">Monthly Dues</h2>
                    <p className="mb-4 text-sm text-muted-foreground">Development / maintenance charges billed to every owned plot each month, by plot size.</p>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TextField label="Rate per Marla per Month (PKR)" helperText="0 turns monthly billing off." {...number('duesRatePerMarla')} />
                        <TextField label="Due on day of the month" helperText="1 to 28" {...number('duesDueDay')} />
                    </div>
                </Card>

                <Card className="p-6">
                    <h2 className="mb-4 text-lg font-semibold text-foreground">Receipts</h2>
                    <div className="max-w-xs">
                        <TextField
                            label="Receipt Prefix"
                            helperText="Used for receipts that don't get a number entered by hand, e.g. R-1733045123."
                            required
                            {...text('receiptPrefix')}
                        />
                    </div>
                </Card>

                {error && <p className="text-sm text-danger">{error}</p>}
                {notice && <p className="text-sm text-success">{notice}</p>}

                <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={!isDirty} loading={saving} className="flex items-center gap-2">
                        <Save size={18} />
                        Save Settings
                    </Button>
                    <Button type="button" variant="secondary" className="flex items-center gap-2" onClick={() => setConfirm('defaults')}>
                        <RotateCcw size={16} />
                        Reset to Defaults
                    </Button>
                </div>
            </form>

            <Modal
                isOpen={confirm !== null}
                onClose={() => setConfirm(null)}
                title="Reset Settings"
                maxWidth="md"
            >
                <div className="space-y-4">
                    <p className="text-sm text-foreground">
                        All settings go back to their default values.
                    </p>
                    <div className="flex gap-3">
                        <Button variant="secondary" className="flex-1" onClick={() => setConfirm(null)}>
                            Cancel
                        </Button>
                        <Button variant="danger" className="flex-1" onClick={() => void handleConfirm()}>
                            Reset
                        </Button>
                    </div>
                </div>
            </Modal>
        </DashboardLayout>
    );
};

export default Settings;
