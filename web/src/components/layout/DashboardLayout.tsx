import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Sidebar } from "./Sidebar";
import { Header, type HeaderProps } from "./Header";
import { usePageTitle } from "../brand/Brand";

interface DashboardLayoutProps extends HeaderProps {
    children: ReactNode;
    /** Set when the page shows a customer view with no staff menu (the portal). */
    hideSidebar?: boolean;
}

/**
 * Every signed-in page: the menu on the left stays put, the top bar stays at
 * the top, and only the page content scrolls. On phones and small tablets the
 * menu is hidden behind a ☰ button and slides in over the page. Printing
 * drops both bars.
 */
export const DashboardLayout = ({ children, hideSidebar, ...header }: DashboardLayoutProps) => {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    usePageTitle(header.title);

    // While the phone menu is open: Escape closes it, and focus moves into it.
    useEffect(() => {
        if (!menuOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
        document.addEventListener("keydown", onKey);
        drawerRef.current?.querySelector<HTMLElement>("button, a")?.focus();
        return () => document.removeEventListener("keydown", onKey);
    }, [menuOpen]);

    // Picking a page (any link in the menu) closes it.
    const closeOnLink = (e: MouseEvent) => {
        if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
    };

    return (
        <div className="flex h-screen overflow-hidden bg-background print:block print:h-auto print:overflow-visible">
            {!hideSidebar && (
                <div className="hidden md:block print:hidden">
                    <Sidebar collapsed={sidebarCollapsed} onToggle={() => setSidebarCollapsed((c) => !c)} />
                </div>
            )}

            {!hideSidebar && menuOpen && (
                <div className="fixed inset-0 z-50 md:hidden print:hidden">
                    <div className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} aria-hidden="true" />
                    <div
                        ref={drawerRef}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Menu"
                        className="absolute inset-y-0 left-0 max-w-[85vw] shadow-2xl"
                        onClick={closeOnLink}
                    >
                        <Sidebar collapsed={false} onToggle={() => {}} onClose={() => setMenuOpen(false)} />
                    </div>
                </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col overflow-y-auto print:overflow-visible">
                <Header {...header} onMenu={hideSidebar ? undefined : () => setMenuOpen(true)} />
                <main className="flex-1 p-4 sm:p-6">{children}</main>
            </div>
        </div>
    );
};
