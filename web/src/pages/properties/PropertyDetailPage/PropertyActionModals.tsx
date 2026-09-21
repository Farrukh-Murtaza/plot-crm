import { Modal } from '../../../components/ui';
import { AddNoteForm, AddPaymentForm, EditOwnerForm, EditPropertyForm } from '../../../forms';
import { ViewDocumentModal } from '../ViewDocument';
import type { Document, OwnerDetail, Payment, PropertyDetail } from '../../../types';

interface PropertyActionModalsProps {
    property: PropertyDetail;
    isLoading: boolean;

    editPlotOpen: boolean;
    onCloseEditPlot: () => void;
    onSaveEditPlot: (data: PropertyDetail) => void;

    editOwnerOpen: boolean;
    onCloseEditOwner: () => void;
    onSaveEditOwner: (data: OwnerDetail) => void;

    addPaymentOpen: boolean;
    onCloseAddPayment: () => void;
    onSaveAddPayment: (data: Payment) => void;

    addNoteOpen: boolean;
    onCloseAddNote: () => void;
    onSaveAddNote: (content: string) => void;

    selectedDocument: Document | null;
    onCloseDocument: () => void;
}

export const PropertyActionModals = ({
    property,
    isLoading,
    editPlotOpen,
    onCloseEditPlot,
    onSaveEditPlot,
    editOwnerOpen,
    onCloseEditOwner,
    onSaveEditOwner,
    addPaymentOpen,
    onCloseAddPayment,
    onSaveAddPayment,
    addNoteOpen,
    onCloseAddNote,
    onSaveAddNote,
    selectedDocument,
    onCloseDocument,
}: PropertyActionModalsProps) => {
    return (
        <>
            <Modal
                isOpen={editPlotOpen}
                onClose={onCloseEditPlot}
                title="Edit Plot Details"
                maxWidth="2xl"
            >
                <EditPropertyForm
                    initialData={property}
                    onSave={onSaveEditPlot}
                    onCancel={onCloseEditPlot}
                    isLoading={isLoading}
                />
            </Modal>

            <Modal
                isOpen={editOwnerOpen}
                onClose={onCloseEditOwner}
                title="Edit Owner Information"
                maxWidth="4xl"
            >
                <EditOwnerForm
                    initialData={property.owner}
                    onSave={onSaveEditOwner}
                    onCancel={onCloseEditOwner}
                    isLoading={isLoading}
                />
            </Modal>

            <Modal
                isOpen={addPaymentOpen}
                onClose={onCloseAddPayment}
                title="Add Payment"
                maxWidth="md"
            >
                <AddPaymentForm
                    onSave={onSaveAddPayment}
                    onCancel={onCloseAddPayment}
                    isLoading={isLoading}
                />
            </Modal>

            <Modal
                isOpen={addNoteOpen}
                onClose={onCloseAddNote}
                title="Add Note"
                maxWidth="md"
            >
                <AddNoteForm
                    onSave={onSaveAddNote}
                    onCancel={onCloseAddNote}
                    isLoading={isLoading}
                />
            </Modal>

            <ViewDocumentModal
                isOpen={!!selectedDocument}
                onClose={onCloseDocument}
                document={selectedDocument}
            />
        </>
    );
};
