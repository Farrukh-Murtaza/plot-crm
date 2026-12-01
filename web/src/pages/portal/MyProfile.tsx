import { Link } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useMyProfile } from '../../api/portal';
import { errorMessage } from '../../api/client';
import { useAuth } from '../../auth/useAuth';
import { useSettings } from '../../data/settings';
import { PortalLayout } from './PortalLayout';

/** The customer's details as the society has them. Changes go through the office (CNIC etc. need checking). */
export const MyProfile = () => {
    const { user } = useAuth();
    const { data: me, isLoading, error } = useMyProfile();
    const settings = useSettings();
    const rows: [string, string | null | undefined][] = me
        ? [
            ['Name', `${me.title} ${me.name}`],
            [me.fatherHusband === 'husband' ? 'Husband' : 'Father', me.fatherHusbandName],
            ['CNIC', me.cnic],
            ['Mobile', me.phone],
            ['WhatsApp', me.whatsapp],
            ['Email', me.email],
            ['Address', me.address],
            ['Occupation', me.occupation === 'Other' ? me.customOccupation : me.occupation],
        ]
        : [];

    return (
        <PortalLayout title="My Profile" icon={UserRound}>
            <div className="space-y-6">
                <Card className="p-6">
                    {isLoading && <p className="text-muted-foreground">Loading…</p>}
                    {error && <p className="text-danger">{errorMessage(error)}</p>}
                    <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                        {rows.map(([label, value]) => (
                            <div key={label}>
                                <dt className="text-xs text-muted-foreground">{label}</dt>
                                <dd className="text-foreground">{value || '—'}</dd>
                            </div>
                        ))}
                    </dl>
                    <p className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">
                        To change any of these details, please contact {settings.companyName}
                        {settings.companyPhone ? ` on ${settings.companyPhone}` : ''}. Changes to your name or CNIC need your original CNIC.
                    </p>
                </Card>
                <Card className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
                    <div>
                        <h2 className="font-semibold text-foreground">Sign-in</h2>
                        <p className="text-sm text-muted-foreground">You sign in with {user?.phone ? `mobile ${user.phone}` : user?.email}.</p>
                    </div>
                    <Link to="/change-password"><Button variant="secondary">Change password</Button></Link>
                </Card>
            </div>
        </PortalLayout>
    );
};

export default MyProfile;
