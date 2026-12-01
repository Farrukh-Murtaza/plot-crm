import { ArrowRightLeft, Ban, History } from 'lucide-react';
import { Card } from '../../../components/ui';
import type { ApiCancellation, ApiTransfer } from '../../../api/types';
import { num } from '../../../api/mappers';
import { PAYMENT_METHODS } from '../../../constants/payment';
import { formatCurrency, formatDate } from '../../../utils/helper';

interface SaleHistoryCardProps {
    transfers?: ApiTransfer[];
    cancellations?: ApiCancellation[];
}

type Event =
    | { kind: 'transfer'; date: string; item: ApiTransfer }
    | { kind: 'cancellation'; date: string; item: ApiCancellation };

const methodLabel = (m: string | null) => PAYMENT_METHODS.find((x) => x.value === m)?.label ?? m ?? '';

/** Transfers and cancellations of this plot, newest first. */
export const SaleHistoryCard = ({ transfers = [], cancellations = [] }: SaleHistoryCardProps) => {
    const events: Event[] = [
        ...transfers.map((t): Event => ({ kind: 'transfer', date: t.transferDate, item: t })),
        ...cancellations.map((c): Event => ({ kind: 'cancellation', date: c.cancelledAt, item: c })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    if (!events.length) return null;

    return (
        <Card className="p-6">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-foreground">
                <History size={20} className="text-primary" />
                Sale History
            </h2>
            <ol className="space-y-4">
                {events.map((e) =>
                    e.kind === 'transfer' ? (
                        <li key={e.item.id} className="flex gap-3">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                                <ArrowRightLeft size={16} className="text-primary" />
                            </div>
                            <div className="text-sm">
                                <p className="font-medium text-foreground">
                                    Transferred from {e.item.fromPerson.name} to {e.item.toPerson.name}
                                </p>
                                <p className="text-muted-foreground">
                                    {formatDate(e.date)}
                                    {num(e.item.fee) > 0 && ` · Transfer fee ${formatCurrency(num(e.item.fee))}`}
                                </p>
                                {e.item.notes && <p className="mt-1 text-muted-foreground">{e.item.notes}</p>}
                            </div>
                        </li>
                    ) : (
                        <li key={e.item.id} className="flex gap-3">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-danger/10">
                                <Ban size={16} className="text-danger" />
                            </div>
                            <div className="text-sm">
                                <p className="font-medium text-foreground">Booking of {e.item.person.name} cancelled</p>
                                <p className="text-muted-foreground">
                                    {formatDate(e.date)} · Paid {formatCurrency(num(e.item.paidAmount))} · Deducted{' '}
                                    {formatCurrency(num(e.item.deduction))} · Refunded {formatCurrency(num(e.item.refundAmount))}
                                    {e.item.refundMethod && ` by ${methodLabel(e.item.refundMethod).toLowerCase()}`}
                                    {e.item.refundReference && ` (${e.item.refundReference})`}
                                </p>
                                <p className="mt-1 text-muted-foreground">Reason: {e.item.reason}</p>
                            </div>
                        </li>
                    ),
                )}
            </ol>
        </Card>
    );
};
