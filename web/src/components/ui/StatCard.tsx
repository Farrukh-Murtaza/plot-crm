import type { LucideIcon } from "lucide-react";
import { Link } from "react-router-dom";

interface StatCardProps {
    title: string;
    value: string | number;
    icon: LucideIcon;
    description?: string;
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
const size = (v: string) => (v.length > 13 ? 'text-xl' : v.length > 10 ? 'text-2xl' : 'text-3xl');

export const StatCard = ({ title, value, icon: Icon, description, to, tone = "primary" }: StatCardProps) => {
    const body = (
        <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
                <p className="text-sm font-medium text-muted-foreground">{title}</p>
                <h3 className={`mt-2 truncate font-bold tabular-nums text-foreground ${size(String(value))}`} title={String(value)}>{value}</h3>
                {description && <p className="mt-2 text-xs text-muted-foreground">{description}</p>}
            </div>
            <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${TONES[tone]}`}>
                <Icon size={22} />
            </div>
        </div>
    );
    const card = "block rounded-dashboard border border-border bg-card p-5 text-card-foreground shadow-sm transition-all hover:shadow-md";
    return to ? (
        <Link to={to} className={`${card} hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-primary`}>
            {body}
        </Link>
    ) : (
        <div className={card}>{body}</div>
    );
};
