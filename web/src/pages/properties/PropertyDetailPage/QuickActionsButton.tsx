import { Download, Eye, Plus, Receipt } from 'lucide-react';
import { Card, Button } from '../../../components/ui';

interface QuickActionsCardProps {
    onAddPayment: () => void;
    onGenerateReceipt?: () => void;
    onDownloadStatement?: () => void;
    onViewDocuments?: () => void;
}

export const QuickActionsCard = ({
    onAddPayment,
    onGenerateReceipt,
    onDownloadStatement,
    onViewDocuments,
}: QuickActionsCardProps) => {
    return (
        <Card className="p-6">
            <h2 className="text-sm font-semibold text-foreground mb-4">
                Quick Actions
            </h2>
            <div className="space-y-2">
                <Button className="w-full justify-start" onClick={onAddPayment}>
                    <Plus size={16} className="mr-2" />
                    Add Payment
                </Button>
                <Button
                    variant="secondary"
                    className="w-full justify-start"
                    onClick={onGenerateReceipt}
                    disabled={!onGenerateReceipt}
                >
                    <Receipt size={16} className="mr-2" />
                    Generate Receipt
                </Button>
                <Button
                    variant="secondary"
                    className="w-full justify-start"
                    onClick={onDownloadStatement}
                    disabled={!onDownloadStatement}
                >
                    <Download size={16} className="mr-2" />
                    Download Statement
                </Button>
                <Button
                    variant="secondary"
                    className="w-full justify-start"
                    onClick={onViewDocuments}
                    disabled={!onViewDocuments}
                >
                    <Eye size={16} className="mr-2" />
                    View All Documents
                </Button>
            </div>
        </Card>
    );
};
