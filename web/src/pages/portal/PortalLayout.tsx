import type { ElementType, ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { Home, KeyRound, UserRound } from 'lucide-react';
import { DashboardLayout } from '../../components/layout/DashboardLayout';

const LINKS = [
    { to: '/portal', label: 'My Plots', icon: Home, end: true },
    { to: '/portal/profile', label: 'Profile', icon: UserRound, end: false },
    { to: '/change-password', label: 'Change password', icon: KeyRound, end: false },
];

/** The customer portal: the same top bar as staff pages, with a few links instead of the staff menu. */
export const PortalLayout = ({ title, icon, onBack, children }: { title: string; icon: ElementType; onBack?: () => void; children: ReactNode }) => (
    <DashboardLayout
        hideSidebar
        title={title}
        icon={icon}
        onBack={onBack}
        actions={
            <nav className="flex items-center gap-1" aria-label="Portal">
                {LINKS.map(({ to, label, icon: Icon, end }) => (
                    <NavLink
                        key={to}
                        to={to}
                        end={end}
                        title={label}
                        aria-label={label}
                        className={({ isActive }) =>
                            `flex items-center gap-2 rounded-lg px-2 py-2 text-sm transition-colors ${isActive ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-muted'}`
                        }
                    >
                        <Icon size={18} />
                        <span className="hidden md:inline">{label}</span>
                    </NavLink>
                ))}
            </nav>
        }
    >
        <div className="mx-auto max-w-5xl">{children}</div>
    </DashboardLayout>
);
