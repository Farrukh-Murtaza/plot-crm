import { Modal } from '../../../components/ui';
import { AddNoteForm, AddPaymentForm, CancelSaleForm, EditOwnerForm, EditPropertyForm, TransferForm, UploadDocumentForm } from '../../../forms';
import { ViewDocumentModal } from '../ViewDocument';
import type { Document, NewPayment, OwnerEditData, PropertyDetail } from '../../../types/types';
import type { BookingInput, CancelInput, SaleTerms, TransferInput } from '../../../api/types';
import type { DocumentType } from '../../../constants/document';
import { emptyPerson } from '../../../utils/person';

/** Server error for the open form, e.g. "Receipt number already exists". */
const ErrorBanner = ({ error }: { error?: string | null }) =>
    error ? (
        <div role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger whitespace-pre-line">
            {error}
        </div>
    ) : null;

interface PropertyActionModalsProps {
    property: PropertyDetail;
    isLoading: boolean;
    error?: string | null;

    editPlotOpen: boolean;
    editPlotMode: 'edit' | 'book';
    onCloseEditPlot: () => void;
    onSaveEditPlot: (data: { mode: 'book'; input: BookingInput } | { mode: 'edit'; terms: SaleTerms }) => void;

    editOwnerOpen: boolean;
    onCloseEditOwner: () => void;
    onSaveEditOwner: (data: OwnerEditData) => void;

    addPaymentOpen: boolean;
    /** e.g. type 'maintenance' and the amount owed when collecting dues. */
    addPaymentInitial?: Partial<NewPayment>;
    onCloseAddPayment: () => void;
    onSaveAddPayment: (data: NewPayment) => void;

    addNoteOpen: boolean;
    onCloseAddNote: () => void;
    onSaveAddNote: (content: string) => void;

    transferOpen: boolean;
    onCloseTransfer: () => void;
    onSaveTransfer: (input: TransferInput) => void;

    cancelSaleOpen: boolean;
    onCloseCancelSale: () => void;
    onSaveCancelSale: (input: CancelInput) => void;

    uploadOpen: boolean;
    onCloseUpload: () => void;
    onSaveUpload: (input: { file: File; name: string; type: DocumentType; share: boolean }) => void;

    selectedDocument: Document | null;
    onCloseDocument: () => void;
    onDeleteDocument?: (doc: Document) => void;
    onToggleShareDocument?: (doc: Document) => void;
}

export const PropertyActionModals = ({
    property,
    isLoading,
    error,
    editPlotOpen,
    editPlotMode,
    onCloseEditPlot,
    onSaveEditPlot,
    editOwnerOpen,
    onCloseEditOwner,
    onSaveEditOwner,
    addPaymentOpen,
    addPaymentInitial,
    onCloseAddPayment,
    onSaveAddPayment,
    addNoteOpen,
    onCloseAddNote,
    onSaveAddNote,
    transferOpen,
    onCloseTransfer,
    onSaveTransfer,
    cancelSaleOpen,
    onCloseCancelSale,
    onSaveCancelSale,
    uploadOpen,
    onCloseUpload,
    onSaveUpload,
    selectedDocument,
    onCloseDocument,
    onDeleteDocument,
    onToggleShareDocument,
}: PropertyActionModalsProps) => {
    const plotLabel = property.block ? `${property.block}-${property.number}` : property.number;
    return (
        <>
            <Modal
                isOpen={editPlotOpen}
                onClose={onCloseEditPlot}
                title={editPlotMode === 'book' ? `Book Property #${property.number}` : 'Edit Price / Plan'}
                maxWidth={editPlotMode === 'book' ? '3xl' : '2xl'}
            >
                {editPlotOpen && (
                    <EditPropertyForm
                        key={editPlotMode}
                        mode={editPlotMode}
                        initialData={property}
                        onSave={onSaveEditPlot}
                        onCancel={onCloseEditPlot}
                        isLoading={isLoading}
                        error={error}
                    />
                )}
            </Modal>

            <Modal
                isOpen={editOwnerOpen}
                onClose={onCloseEditOwner}
                title="Edit Owner Information"
                maxWidth="4xl"
            >
                <ErrorBanner error={editOwnerOpen ? error : null} />
                <EditOwnerForm
                    key={editOwnerOpen ? 'open' : 'closed'}
                    initialData={{
                        owner: property.owner ?? emptyPerson(),
                        registeredAt: property.ownership?.registeredAt,
                        nominee: property.nominee && property.nomineePerson
                            ? {
                                person: property.nomineePerson,
                                relation: property.nominee.nomineeRelation,
                                relationName: property.nominee.nomineeRelationName,
                            }
                            : null,
                    }}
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
                <ErrorBanner error={addPaymentOpen ? error : null} />
                <AddPaymentForm
                    key={addPaymentOpen ? `open-${addPaymentInitial?.type ?? ''}` : 'closed'}
                    initial={addPaymentInitial}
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
                <ErrorBanner error={addNoteOpen ? error : null} />
                <AddNoteForm
                    onSave={onSaveAddNote}
                    onCancel={onCloseAddNote}
                    isLoading={isLoading}
                />
            </Modal>

            <Modal isOpen={transferOpen} onClose={onCloseTransfer} title={`Transfer Plot ${plotLabel}`} maxWidth="3xl">
                {transferOpen && (
                    <TransferForm property={property} onSave={onSaveTransfer} onCancel={onCloseTransfer} isLoading={isLoading} error={error} />
                )}
            </Modal>

            <Modal isOpen={cancelSaleOpen} onClose={onCloseCancelSale} title={`Cancel Booking: Plot ${plotLabel}`} maxWidth="2xl">
                {cancelSaleOpen && (
                    <CancelSaleForm
                        propertyId={property.id}
                        plotLabel={plotLabel}
                        onSave={onSaveCancelSale}
                        onCancel={onCloseCancelSale}
                        isLoading={isLoading}
                        error={error}
                    />
                )}
            </Modal>

            <Modal isOpen={uploadOpen} onClose={onCloseUpload} title="Upload Document" maxWidth="md">
                {uploadOpen && <UploadDocumentForm onSave={onSaveUpload} onCancel={onCloseUpload} isLoading={isLoading} error={error} />}
            </Modal>

            <ViewDocumentModal
                key={selectedDocument?.id ?? 'none'}
                document={selectedDocument}
                onClose={onCloseDocument}
                onDelete={onDeleteDocument}
                onToggleShare={onToggleShareDocument}
                deleting={isLoading}
                deleteError={selectedDocument ? error : null}
            />
        </>
    );
};
