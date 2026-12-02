import { useEffect, useRef, useState, type ElementType } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, FileText, MoreHorizontal, Plus } from 'lucide-react';
import { Button, Card } from '../../../components/ui';
import { PropertyStatusBadge } from '../../../components/badges';
import type { PropertyDetail } from '../../../types/types';
import { formatCurrency, formatDate } from '../../../utils/helper';

export interface MenuAction {
    label: string;
    icon: ElementType;
    onClick: () => void;
    danger?: boolean;
}

interface PropertyHeaderProps {
    property: PropertyDetail;
    onBook?: () => void;
    onAddPayment?: () => void;
    onTransfer?: () => void;
    /** Link to the printable account statement. */
    statementHref?: string;
    /** Less-used actions, under "More". */
    more: MenuAction[];
}

/**
 * Plot title, status and details; the main actions; the owner, money figures
 * and how much is paid. Sits above the tabs.
 */
export const PropertyHeader = ({ property, onBook, onAddPayment, onTransfer, statementHref, more }: PropertyHeaderProps) => {
    const finance = property.financialData;
    const total = finance?.totalAmount ?? 0;
    const paid = finance?.totalPaid ?? 0;
    const pct = total > 0 ? Math.min(Math.round((paid / total) * 100), 100) : 0;
    const next = property.installmentPlan?.nextDueDate;
    const details = [
        property.block && `Block ${property.block}`,
        property.street && `Street ${property.street}`,
        `${property.size} Marla`,
        `${property.dimensions.width} × ${property.dimensions.length} ft`,
        property.isCorner && 'Corner',
        property.isParkFace && 'Park facing',
        property.isFortyFeet && '40 ft road',
    ].filter(Boolean).join(' · ');

    return (
        <Card className="p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-2xl font-bold text-foreground">Property #{property.number}</h1>
                        <PropertyStatusBadge status={property.status} />
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{details}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 print:hidden">
                    {onBook && <Button onClick={onBook}>Book / Sell Plot</Button>}
                    {onAddPayment && (
                        <Button onClick={onAddPayment}><Plus size={16} className="mr-1" /> Payment</Button>
                    )}
                    {onTransfer && (
                        <Button variant="secondary" onClick={onTransfer}><ArrowRightLeft size={16} className="mr-1.5" /> Transfer</Button>
                    )}
                    {statementHref && (
                        <Link
                            to={statementHref}
                            target="_blank"
                            aria-label="Account statement"
                            className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-4 py-2.5 font-semibold text-foreground transition-all duration-200 hover:bg-muted"
                        >
                            <FileText size={16} /> Statement
                        </Link>
                    )}
                    {more.length > 0 && <MoreMenu actions={more} />}
                </div>
            </div>

            {property.owner && (
                <div className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-5 sm:grid-cols-3 lg:grid-cols-5">
                    <Figure label="Owner" value={`${property.owner.title} ${property.owner.name}`} sub={property.owner.phone} />
                    <Figure label="Total price" value={formatCurrency(total)} sub={finance?.ratePerMarla ? `${formatCurrency(finance.ratePerMarla)} / marla` : undefined} />
                    <Figure label="Paid" value={formatCurrency(paid)} tone="success" />
                    <Figure label="Pending" value={formatCurrency(finance?.pendingAmount ?? 0)} tone="danger" />
                    <Figure label="Next installment" value={next ? formatDate(next) : '—'} />
                </div>
            )}
            {total > 0 && (
                <div className="mt-4">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{pct}% of the price paid</p>
                </div>
            )}
        </Card>
    );
};

const Figure = ({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'success' | 'danger' }) => (
    <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`truncate text-base font-bold sm:text-lg ${tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : 'text-foreground'}`}>{value}</p>
        {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
    </div>
);

/** "⋯ More": a small menu that closes on outside click or Escape. */
const MoreMenu = ({ actions }: { actions: MenuAction[] }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div ref={ref} className="relative">
            <Button variant="secondary" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
                <MoreHorizontal size={16} className="mr-1.5" /> More
            </Button>
            {open && (
                <div role="menu" className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-xl border border-border bg-card py-1 shadow-lg">
                    {actions.map(({ label, icon: Icon, onClick, danger }) => (
                        <button
                            key={label}
                            type="button"
                            role="menuitem"
                            onClick={() => { setOpen(false); onClick(); }}
                            className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm hover:bg-muted ${danger ? 'text-danger' : 'text-foreground'}`}
                        >
                            <Icon size={16} /> {label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
