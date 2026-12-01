import { useState, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Header, type HeaderProps } from "./Header";

interface DashboardLayoutProps extends HeaderProps {
    children: ReactNode;
    /** Set when the page shows a customer view with no staff menu (the portal). */
    hideSidebar?: boolean;
}

/**
 * Every signed-in page: the menu on the left stays put, the top bar stays at
 * the top, and only the page content scrolls. Printing drops both bars.
 */
export const DashboardLayout = ({ children, hideSidebar, ...header }: DashboardLayoutProps) => {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

    return (
        <div className="flex h-screen overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
            {!hideSidebar && (
                <div className="print:hidden">
                    <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((c) => !c)} />
                </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col overflow-y-auto print:overflow-visible">
                <Header {...header} />
                <main className="flex-1 p-4 sm:p-6">{children}</main>
            </div>
        </div>
    );
};
