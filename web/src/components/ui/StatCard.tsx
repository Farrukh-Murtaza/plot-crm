import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface StatCardProps {
    title: string;
    value: string | number;
    icon: LucideIcon;
    /** One quiet line under the figure; may hold a change chip. */
    description?: ReactNode;
    /** Makes the whole card a link to the page behind the number. */
    to?: string;
    /** Colours the icon to draw the eye (e.g. overdue money). */
    tone?: "primary" | "success" | "warning" | "danger";
}

const TONES = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/10 text-success",
    warning: "bg-warning/10 text-warning",
    danger: "bg-danger/10 text-danger",
};

/** Long amounts (Rs 111,969,073) get a smaller size instead of being cut off. */
const size = (v: string) => (v.length > 15 ? 'text-xl' : v.length > 12 ? 'text-2xl' : 'text-[1.75rem] leading-9');

/** A headline figure: label, big number, one line of context. */
export const StatCard = ({ title, value, icon: Icon, description, to, tone = "primary" }: StatCardProps) => {
    const body = (
        <>
            <div className="flex items-center justify-between gap-3">
                <p className="truncate text-sm font-medium text-muted-foreground">{title}</p>
                <span className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${TONES[tone]}`}>
                    <Icon size={16} />
                </span>
            </div>
            <p className={`mt-2 truncate font-bold tabular-nums tracking-tight text-foreground ${size(String(value))}`} title={String(value)}>{value}</p>
            {description && <div className="mt-1.5 truncate text-xs text-muted-foreground">{description}</div>}
        </>
    );
    const card = "block min-w-0 rounded-dashboard border border-border bg-card p-4 text-card-foreground shadow-sm transition-all sm:p-5";
    return to ? (
        <Link to={to} className={`${card} hover:border-primary/50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary`}>
            {body}
        </Link>
    ) : (
        <div className={card}>{body}</div>
    );
};
