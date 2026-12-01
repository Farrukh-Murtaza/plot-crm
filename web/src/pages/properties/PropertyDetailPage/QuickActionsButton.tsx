import { ArrowRightLeft, Ban, Plus, Upload } from 'lucide-react';
import { Card, Button } from '../../../components/ui';

/** Each action shows only when its handler is given (permission and plot state decide that). */
interface QuickActionsCardProps {
    onAddPayment?: () => void;
    onTransfer?: () => void;
    onUploadDocument?: () => void;
    onCancelSale?: () => void;
}

export const QuickActionsCard = ({ onAddPayment, onTransfer, onUploadDocument, onCancelSale }: QuickActionsCardProps) => {
    if (!onAddPayment && !onTransfer && !onUploadDocument && !onCancelSale) return null;

    return (
        <Card className="p-6 print:hidden">
            <h2 className="mb-4 text-sm font-semibold text-foreground">Quick Actions</h2>
            <div className="space-y-2">
                {onAddPayment && (
                    <Button className="w-full justify-start" onClick={onAddPayment}>
                        <Plus size={16} className="mr-2" />
                        Add Payment
                    </Button>
                )}
                {onTransfer && (
                    <Button variant="secondary" className="w-full justify-start" onClick={onTransfer}>
                        <ArrowRightLeft size={16} className="mr-2" />
                        Transfer Ownership
                    </Button>
                )}
                {onUploadDocument && (
                    <Button variant="secondary" className="w-full justify-start" onClick={onUploadDocument}>
                        <Upload size={16} className="mr-2" />
                        Upload Document
                    </Button>
                )}
                {onCancelSale && (
                    <Button variant="ghost" className="w-full justify-start text-danger hover:bg-danger/10" onClick={onCancelSale}>
                        <Ban size={16} className="mr-2" />
                        Cancel Booking
                    </Button>
                )}
            </div>
        </Card>
    );
};
