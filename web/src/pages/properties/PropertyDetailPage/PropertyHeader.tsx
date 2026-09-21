import {
    ArrowLeft,
    Download,
    Home,
    LogOut,
    Moon,
    Printer,
    Sun,
} from "lucide-react";

interface PropertyDetailHeaderProps {
    propertyNumber: string | number;
    userEmail?: string;
    theme: "light" | "dark";
    onBack: () => void;
    onToggleTheme: () => void;
    onDownload?: () => void;
    onPrint?: () => void;
    onLogout: () => void;
}

export const PropertyHeader = ({
    propertyNumber,
    userEmail,
    theme,
    onBack,
    onToggleTheme,
    onDownload,
    onPrint,
    onLogout,
}: PropertyDetailHeaderProps) => {
    const userInitial = userEmail?.[0]?.toUpperCase() || "U";

    return (
        <nav className="sticky top-0 z-40 bg-card border-b border-border backdrop-blur-sm">
            <div className="container mx-auto px-4">
                <div className="flex items-center justify-between min-h-16 py-2 gap-2">
                    {/* Left Section */}
                    <div className="flex items-center gap-2 min-w-0">
                        <button
                            type="button"
                            onClick={onBack}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            aria-label="Go back"
                        >
                            <ArrowLeft
                                size={20}
                                className="text-muted-foreground"
                            />
                        </button>

                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-8 h-8 bg-linear-to-br from-primary to-primary-hover rounded-lg flex items-center justify-center shrink-0">
                                <Home
                                    size={18}
                                    className="text-primary-foreground"
                                />
                            </div>

                            <span className="text-base sm:text-lg font-bold text-foreground truncate">
                                Property #{propertyNumber} Details
                            </span>
                        </div>
                    </div>

                    {/* Right Section */}
                    <div className="flex items-center gap-1 sm:gap-3 shrink-0">
                        <button
                            type="button"
                            onClick={onDownload}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            aria-label="Download property details"
                        >
                            <Download
                                size={18}
                                className="text-muted-foreground"
                            />
                        </button>

                        <button
                            type="button"
                            onClick={onPrint}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            aria-label="Print property details"
                        >
                            <Printer
                                size={18}
                                className="text-muted-foreground"
                            />
                        </button>

                        <button
                            type="button"
                            onClick={onToggleTheme}
                            className="p-2 rounded-lg hover:bg-muted transition-colors"
                            aria-label={
                                theme === "dark"
                                    ? "Switch to light mode"
                                    : "Switch to dark mode"
                            }
                        >
                            {theme === "dark" ? (
                                <Sun
                                    size={20}
                                    className="text-warning"
                                />
                            ) : (
                                <Moon
                                    size={20}
                                    className="text-muted-foreground"
                                />
                            )}
                        </button>

                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                                <span className="text-sm font-semibold text-primary">
                                    {userInitial}
                                </span>
                            </div>

                            <button
                                type="button"
                                onClick={onLogout}
                                className="p-2 rounded-lg hover:bg-muted transition-colors"
                                aria-label="Logout"
                            >
                                <LogOut
                                    size={18}
                                    className="text-muted-foreground"
                                />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </nav>
    );
};