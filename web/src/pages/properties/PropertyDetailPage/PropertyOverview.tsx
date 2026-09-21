import { Edit } from 'lucide-react';
import { Card, Button } from '../../../components/ui';
import { PropertyStatusBadge } from '../../../components/badges';
import type { PropertyDetail } from '../../../types';
import { formatCurrency } from '../../../utils/helper';

interface PropertyOverviewProps {
    property: PropertyDetail;
    onEdit: () => void;
}

export const PropertyOverview = ({ property, onEdit }: PropertyOverviewProps) => {
    return (
        <Card className="p-6">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between">
                <div>
                    <div className="flex items-center gap-3 mb-2">
                        <h1 className="text-2xl font-bold text-foreground">
                            Property #{property.number}
                        </h1>
                        <PropertyStatusBadge status={property.status} />
                    </div>

                    <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                        <span>Block {property.block}</span>
                        <span>• Street {property.street}</span>
                        <span>• {property.size} Marla</span>
                        {property.isCorner && (
                            <span className="text-primary font-medium">Corner Property</span>
                        )}
                        {(property.parkFaceCharges ?? 0) > 0 && (
                            <span className="text-primary">
                                Park Face: {property.parkFaceCharges}%
                            </span>
                        )}
                    </div>
                </div>

                <div className="mt-4 md:mt-0 flex gap-2">
                    <Button
                        variant="secondary"
                        className="flex items-center gap-1"
                        onClick={onEdit}
                    >
                        <Edit size={14} />
                        Edit Plot
                    </Button>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-border">
                <div>
                    <p className="text-xs text-muted-foreground">Total Price</p>
                    <p className="text-base sm:text-lg font-bold text-foreground truncate">
                        {formatCurrency(property.totalAmount)}
                    </p>
                </div>
                <div>
                    <p className="text-xs text-muted-foreground">Rate per Marla</p>
                    <p className="text-base sm:text-lg font-bold text-foreground truncate">
                        {formatCurrency(property.ratePerMarla)}
                    </p>
                </div>
                <div>
                    <p className="text-xs text-muted-foreground">Total Paid</p>
                    <p className="text-lg font-bold text-success">
                        {formatCurrency(property.totalPaid)}
                    </p>
                </div>
                <div>
                    <p className="text-xs text-muted-foreground">Pending</p>
                    <p className="text-lg font-bold text-danger">
                        {formatCurrency(property.pendingAmount)}
                    </p>
                </div>
            </div>
        </Card>
    );
};
