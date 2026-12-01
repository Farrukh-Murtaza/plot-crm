import {
    BarChart3,
    BookOpen,
    Building2,
    CalendarRange,
    ChevronLeft,
    ChevronRight,
    Home,
    FileSpreadsheet,
    KeyRound,
    Landmark,
    LayoutDashboard,
    LogOut,
    Settings,
    Users,
} from "lucide-react";
import { SidebarNavItem } from "./SidebarNavItem";
import { useAuth } from "../../auth/useAuth";
import type { Permission } from "../../auth/AuthContext";

interface SidebarProps {
    collapsed: boolean;
    onToggle: () => void;
}

interface NavItem {
    label: string;
    icon: React.ElementType;
    href: string;
    /** Hidden unless the user has this permission (the server enforces it too). */
    permission?: Permission;
}

const navigation: NavItem[] = [
    {
        label: "Dashboard",
        icon: LayoutDashboard,
        href: "/dashboard",
    },
    {
        label: "Properties",
        icon: Building2,
        href: "/properties",
        permission: "properties:read",
    },
    {
        label: "Customers",
        icon: Users,
        href: "/customers",
        permission: "customers:read",
    },
    {
        label: "Reports",
        icon: BarChart3,
        href: "/reports",
        permission: "reports:read",
    },
];

/** The books: shown under an "Accounts" heading. */
const accountsNavigation: NavItem[] = [
    { label: "Chart of Accounts", icon: BookOpen, href: "/accounts", permission: "accounts:read" },
    { label: "Vouchers", icon: FileSpreadsheet, href: "/vouchers", permission: "journal:read" },
    { label: "Statements", icon: Landmark, href: "/statements", permission: "reports:read" },
    { label: "Fiscal Periods", icon: CalendarRange, href: "/fiscal-periods", permission: "accounts:read" },
];

export const Sidebar = ({
    collapsed,
    onToggle,
}: SidebarProps) => {
    const { user, can, signOut } = useAuth();
    const allowed = (item: NavItem) => !item.permission || can(item.permission);
    const items = navigation.filter(allowed);
    const accountItems = accountsNavigation.filter(allowed);

    return (
        <aside
            className={`
                relative
                flex
                h-screen
                flex-col
                border-r
                border-border
                bg-surface
                transition-all
                duration-300
                ease-in-out
                ${collapsed ? "w-20" : "w-64"}
            `}
        >
            {/* Logo */}
            <div
                className={`
                    flex
                    h-16
                    items-center
                    border-b
                    border-border
                    px-4
                    ${collapsed
                        ? "justify-center"
                        : "justify-between"
                    }
                `}
            >
                <div className="flex items-center gap-3 overflow-hidden">
                    <div
                        className="
                            flex
                            size-9
                            shrink-0
                            items-center
                            justify-center
                            rounded-lg
                            bg-primary
                            text-primary-foreground
                        "
                    >
                        <Home size={20} />
                    </div>

                    {!collapsed && (
                        <span
                            className="
                                whitespace-nowrap
                                font-bold
                                text-foreground
                            "
                        >
                            Royal Estates
                        </span>
                    )}
                </div>

                {!collapsed && (
                    <button
                        type="button"
                        onClick={onToggle}
                        className="
                            flex
                            size-8
                            items-center
                            justify-center
                            rounded-md
                            text-muted-foreground
                            transition-colors
                            hover:bg-muted
                            hover:text-foreground
                        "
                        aria-label="Collapse sidebar"
                    >
                        <ChevronLeft size={18} />
                    </button>
                )}
            </div>

            {/* Navigation */}
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
                {items.map((item) => (
                    <SidebarNavItem
                        key={item.label}
                        label={item.label}
                        icon={item.icon}
                        to={item.href}
                        collapsed={collapsed}
                        end={item.href === "/dashboard"}
                    />
                ))}

                {accountItems.length > 0 && (
                    <>
                        {collapsed ? (
                            <div className="mx-3 my-3 border-t border-border" />
                        ) : (
                            <p className="px-3 pt-5 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Accounts</p>
                        )}
                        {accountItems.map((item) => (
                            <SidebarNavItem key={item.label} label={item.label} icon={item.icon} to={item.href} collapsed={collapsed} />
                        ))}
                    </>
                )}
            </nav>

            {/* Bottom Navigation */}
            <div className="border-t border-border p-3 space-y-1">
                {can("settings:manage") && (
                    <SidebarNavItem
                        label="Settings"
                        icon={Settings}
                        to="/settings"
                        collapsed={collapsed}
                    />
                )}
                <SidebarNavItem
                    label="Change Password"
                    icon={KeyRound}
                    to="/change-password"
                    collapsed={collapsed}
                />

                {user && !collapsed && (
                    <div className="px-3 pt-2 text-xs text-muted-foreground">
                        <p className="truncate font-medium text-foreground">{user.name}</p>
                        <p className="capitalize">{user.role.toLowerCase()}</p>
                    </div>
                )}
                <button
                    type="button"
                    onClick={() => void signOut()}
                    title="Sign out"
                    className={`
                        flex h-11 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium
                        text-muted-foreground transition-colors hover:bg-muted hover:text-foreground
                        ${collapsed ? "justify-center" : ""}
                    `}
                >
                    <LogOut size={20} />
                    {!collapsed && "Sign out"}
                </button>

                {/* Expand button when collapsed */}
                {collapsed && (
                    <button
                        type="button"
                        onClick={onToggle}
                        className="
                            mt-2
                            flex
                            h-11
                            w-full
                            items-center
                            justify-center
                            rounded-lg
                            text-muted-foreground
                            transition-colors
                            hover:bg-muted
                            hover:text-foreground
                        "
                        aria-label="Expand sidebar"
                        title="Expand sidebar"
                    >
                        <ChevronRight size={20} />
                    </button>
                )}
            </div>
        </aside>
    );
};