import type { ElementType, ReactNode } from "react";
import { ArrowLeft, LogOut, Menu, Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/useTheme";
import { useAuth } from "../../auth/useAuth";

export interface HeaderProps {
    /** Page name shown next to the icon, e.g. "Properties". */
    title: string;
    icon: ElementType;
    /** Shows a back arrow before the title (detail pages). */
    onBack?: () => void;
    /** Page-specific buttons, placed before the theme toggle (e.g. Print). */
    actions?: ReactNode;
    /** Opens the menu on small screens (set by the layout). */
    onMenu?: () => void;
}

const iconButton = "p-2 rounded-lg hover:bg-muted transition-colors";

/** Top bar shared by every signed-in page: page title on the left, theme and account on the right. */
export const Header = ({ title, icon: Icon, onBack, actions, onMenu }: HeaderProps) => {
    const { theme, toggleTheme } = useTheme();
    const { user, signOut } = useAuth();

    return (
        <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur-sm print:hidden">
            <div className="flex h-16 items-center justify-between gap-2 px-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-2">
                    {onMenu && (
                        <button type="button" onClick={onMenu} className={`${iconButton} md:hidden`} aria-label="Open menu">
                            <Menu size={20} className="text-muted-foreground" />
                        </button>
                    )}
                    {onBack && (
                        <button type="button" onClick={onBack} className={iconButton} aria-label="Go back">
                            <ArrowLeft size={20} className="text-muted-foreground" />
                        </button>
                    )}
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-linear-to-br from-primary to-primary-hover">
                        <Icon size={18} className="text-primary-foreground" />
                    </div>
                    <h1 className="truncate text-base font-bold text-foreground sm:text-lg">{title}</h1>
                </div>

                <div className="flex shrink-0 items-center gap-1 sm:gap-3">
                    {actions}
                    <button
                        type="button"
                        onClick={toggleTheme}
                        className={iconButton}
                        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
                    >
                        {theme === "dark"
                            ? <Sun size={20} className="text-warning" />
                            : <Moon size={20} className="text-muted-foreground" />}
                    </button>
                    <div className="flex items-center gap-2">
                        <div
                            className="flex size-8 items-center justify-center rounded-full bg-primary/10"
                            title={user?.name}
                        >
                            <span className="text-sm font-semibold text-primary">
                                {user?.name?.[0]?.toUpperCase() || "U"}
                            </span>
                        </div>
                        <button type="button" onClick={() => void signOut()} className={iconButton} aria-label="Sign out" title="Sign out">
                            <LogOut size={18} className="text-muted-foreground" />
                        </button>
                    </div>
                </div>
            </div>
        </header>
    );
};
