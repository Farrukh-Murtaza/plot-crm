import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Save, Settings as SettingsIcon } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import { Button, Card, Modal, Select, TextField, Textarea } from '../../components/ui';
import { changePassword } from '../../api/auth';
import { useAuth } from '../../auth/useAuth';
import { useUrlState } from '../../utils/useUrlState';
import { NewPasswordForm } from '../auth/NewPasswordForm';
import { ActivityPanel } from './AuditLog';
import { UsersPanel } from './Users';
import { RolesPanel } from './RolesPanel';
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

/** Company details and booking defaults: the "Company & defaults" tab. */
const CompanySettings = () => {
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
        <>
            <p className="mb-4 text-sm text-muted-foreground">Company details (shown on receipts) and the defaults used in the booking form. Saved for everyone in the office.</p>

            <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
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
                        <div className="mt-5">
                        <Textarea
                            label="Payment instructions on bills"
                            name="billNote"
                            rows={3}
                            maxLength={600}
                            placeholder="e.g. Pay at the site office by the 10th, or deposit in Meezan Bank, A/C title: …, A/C no: …"
                            helperText="Printed on every dues bill. Left empty, bills show the company phone instead."
                            value={draft.billNote}
                            onChange={(e) => { edited.current = true; setNotice(null); setDraft((prev) => ({ ...prev, billNote: e.target.value })); }}
                        />
                        </div>
                    </Card>

                    <Card className="p-6">
                        <h2 className="mb-4 text-lg font-semibold text-foreground">Receipts</h2>
                        <div>
                            <TextField
                                label="Receipt Prefix"
                                helperText="Used for receipts that don't get a number entered by hand, e.g. R-1733045123."
                                required
                                {...text('receiptPrefix')}
                            />
                        </div>
                    </Card>
                </div>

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
        </>
    );
};

/** The signed-in person's details and their own password. Every staff member sees this. */
const MyAccount = () => {
    const { user } = useAuth();
    const [changedAt, setChangedAt] = useState<number | null>(null);
    if (!user) return null;

    return (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
            <Card className="p-6">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Your account</h2>
                <div className="flex items-center gap-4">
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xl font-bold text-primary">
                        {user.name.trim().charAt(0).toUpperCase() || '?'}
                    </span>
                    <div className="min-w-0">
                        <p className="truncate text-lg font-semibold text-foreground">{user.name}</p>
                        <p className="truncate text-sm text-muted-foreground">{[user.email, user.phone].filter(Boolean).join(' · ')}</p>
                    </div>
                </div>
                <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                    <dt className="text-muted-foreground">Role</dt>
                    <dd><span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary">{user.roleName}</span></dd>
                </dl>
            </Card>
            <Card className="p-6">
                <h2 className="mb-4 text-lg font-semibold text-foreground">Change password</h2>
                {changedAt && <p role="status" className="mb-4 rounded-xl border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">Password changed.</p>}
                <NewPasswordForm
                    key={changedAt ?? 0}
                    askCurrent
                    submitLabel="Save Password"
                    onSubmit={async (newPassword, currentPassword) => {
                        await changePassword(currentPassword, newPassword);
                        setChangedAt(Date.now());
                    }}
                />
            </Card>
        </div>
    );
};

type TabKey = 'account' | 'company' | 'users' | 'roles' | 'activity';

/** Settings: your own account for everyone; company defaults, users and the activity log for admins. */
export const Settings = () => {
    const { can } = useAuth();
    const tabs: { key: TabKey; label: string }[] = [
        { key: 'account', label: 'My account' },
        ...(can('settings:manage') ? [{ key: 'company' as const, label: 'Company & defaults' }] : []),
        ...(can('users:manage') ? [{ key: 'users' as const, label: 'Users' }] : []),
        ...(can('roles:manage') ? [{ key: 'roles' as const, label: 'Roles & permissions' }] : []),
        ...(can('audit:read') ? [{ key: 'activity' as const, label: 'Activity log' }] : []),
    ];
    const [asked, setTab] = useUrlState('tab', 'account');
    const tab = tabs.find((t) => t.key === asked)?.key ?? 'account';

    return (
        <DashboardLayout title="Settings" icon={SettingsIcon}>
            {tabs.length > 1 && (
                <div role="tablist" aria-label="Settings" className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.key}
                            ref={tab === t.key ? (el) => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined}
                            onClick={() => setTab(t.key)}
                            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${tab === t.key ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            )}
            {tab === 'account' && <MyAccount />}
            {tab === 'company' && <CompanySettings />}
            {tab === 'users' && <UsersPanel />}
            {tab === 'roles' && <RolesPanel />}
            {tab === 'activity' && <ActivityPanel />}
        </DashboardLayout>
    );
};

export default Settings;
