import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, Home, Printer } from 'lucide-react';
import { useAuth } from '../../../auth/useAuth';
import { errorMessage } from '../../../api/client';
import {
    useAddNote,
    useAddPayment,
    useBookProperty,
    useCancelSale,
    useConfirmPayment,
    useDeleteDocument,
    useShareDocument,
    usePropertyDetail,
    useSaveOwner,
    useTransferProperty,
    useUpdateSaleTerms,
    useUploadDocument,
} from '../../../api/queries';
import { toPersonInput } from '../../../api/mappers';
import type { BookingInput, CancelInput, SaleTerms, TransferInput } from '../../../api/types';
import type { DocumentType } from '../../../constants/document';
import type { Document, NewPayment, OwnerEditData, Payment } from '../../../types/types';
import type { PaymentFilter } from '../../../constants/payment';
import { nomineeToPerson } from '../../../utils/person';
import { Button } from '../../../components/ui';
import { FullPageSpinner } from '../../../auth/RequireAuth';
import { DashboardLayout } from '../../../components/layout/DashboardLayout';

import { PropertyOverview } from './PropertyOverview';
import { OwnerInformation } from './OwnerInformation';
import { PaymentHistoryCard } from './PaymentSection/PaymentHistoryCard';
import { InstallmentScheduleCard } from './InstallmentScheduleCard';
import { QuickActionsCard } from '../PropertyDetailPage/QuickActionsButton';
import { DocumentsSection } from './DocumentsSection';
import { NotesSection } from './NotesSection';
import { PropertyActionModals } from './PropertyActionModals';
import { SaleHistoryCard } from './SaleHistoryCard';
import { DuesCard } from './DuesCard';
import { SlipModal } from './PaymentSection/SlipModal';
import { monthName } from '../../../utils/accounting';

type ModalKey = 'editPlot' | 'bookPlot' | 'editOwner' | 'addPayment' | 'addNote' | 'transfer' | 'cancelSale' | 'upload';

export const PropertyDetailPage = () => {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { can } = useAuth();

    const { data: property, isLoading, error: loadError } = usePropertyDetail(id);

    const updateTerms = useUpdateSaleTerms();
    const bookProperty = useBookProperty();
    const saveOwner = useSaveOwner();
    const addPayment = useAddPayment();
    const confirmPayment = useConfirmPayment();
    const addNote = useAddNote();
    const transfer = useTransferProperty();
    const cancelSale = useCancelSale();
    const uploadDocument = useUploadDocument();
    const deleteDocument = useDeleteDocument();
    const shareDocument = useShareDocument();

    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
    const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
    const [openModal, setOpenModal] = useState<ModalKey | null>(null);
    const [slipPayment, setSlipPayment] = useState<Payment | null>(null);
    const [paymentInitial, setPaymentInitial] = useState<Partial<NewPayment> | undefined>(undefined);

    const mutations = {
        editPlot: updateTerms, bookPlot: bookProperty, editOwner: saveOwner, addPayment, addNote,
        transfer, cancelSale, upload: uploadDocument,
    };
    // The open form's request: its spinner and error. The document viewer's request is a delete.
    const active = openModal ? mutations[openModal] : selectedDocument ? deleteDocument : null;

    const closeModal = () => {
        active?.reset();
        setOpenModal(null);
    };

    if (isLoading) return <FullPageSpinner />;

    if (!property || !id) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
                <p className="text-lg text-foreground">
                    {loadError ? `Couldn't load this plot: ${errorMessage(loadError)}` : 'Property not found.'}
                </p>
                <Button onClick={() => navigate('/properties')}>Back to Properties</Button>
            </div>
        );
    }

    const isOwned = !!property.ownership;
    const canSell = can('sales:write');

    // ---------- Save handlers: each one is a server call; the page refreshes from the response ----------

    const handleSaveEditPlot = (data: { mode: 'book'; input: BookingInput } | { mode: 'edit'; terms: SaleTerms }) => {
        if (data.mode === 'edit') updateTerms.mutate({ propertyId: id, terms: data.terms }, { onSuccess: closeModal });
        else bookProperty.mutate({ propertyId: id, input: data.input }, { onSuccess: closeModal });
    };

    const handleSaveEditOwner = ({ owner, nominee }: OwnerEditData) => {
        const nomineePerson = nominee?.person.name.trim() ? nomineeToPerson(nominee) : null;
        saveOwner.mutate(
            {
                propertyId: id,
                owner,
                hadNominee: !!property.nominee,
                nominee: nominee && nomineePerson
                    ? {
                        nominee: nomineePerson.id ? { personId: nomineePerson.id } : { person: toPersonInput(nomineePerson) },
                        relation: nominee.relation,
                        relationName: nominee.relationName,
                    }
                    : null,
            },
            { onSuccess: closeModal },
        );
    };

    const handleSaveAddPayment = (payment: NewPayment) =>
        addPayment.mutate({ propertyId: id, payment }, { onSuccess: closeModal });

    const handleSaveAddNote = (content: string) =>
        addNote.mutate({ propertyId: id, content: content.trim() }, { onSuccess: closeModal });

    const handleSaveTransfer = (input: TransferInput) =>
        transfer.mutate({ propertyId: id, input }, { onSuccess: closeModal });

    const handleSaveCancelSale = (input: CancelInput) =>
        cancelSale.mutate({ propertyId: id, input }, { onSuccess: closeModal });

    const handleSaveUpload = (input: { file: File; name: string; type: DocumentType; share: boolean }) =>
        uploadDocument.mutate({ propertyId: id, ...input }, { onSuccess: closeModal });

    const closeDocument = () => {
        deleteDocument.reset();
        setSelectedDocument(null);
    };

    // Payments of a cancelled sale stay on record (see Sale History) but aren't part of the current sale.
    const currentPayments = property.payments.filter((p) => !p.cancelled);

    return (
        <DashboardLayout
            title={`Property #${property.number} Details`}
            icon={Home}
            onBack={() => navigate(-1)}
            actions={
                <>
                {isOwned && can('payments:read') && (
                    <Link
                        to={`/properties/${id}/statement`}
                        target="_blank"
                        className="flex items-center gap-1 rounded-lg p-2 text-sm text-muted-foreground transition-colors hover:bg-muted"
                        title="Account statement"
                        aria-label="Account statement"
                    >
                        <FileText size={18} /> <span className="hidden sm:inline">Statement</span>
                    </Link>
                )}
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                    aria-label="Print property details"
                    title="Print"
                >
                    <Printer size={18} className="text-muted-foreground" />
                </button>
                </>
            }
        >
            <div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Column */}
                    <div className="lg:col-span-2 space-y-6">
                        <PropertyOverview
                            property={property}
                            onEdit={canSell && isOwned ? () => setOpenModal('editPlot') : undefined}
                            onBook={canSell && property.status === 'available' ? () => setOpenModal('bookPlot') : undefined}
                        />

                        {property.owner && (
                            <OwnerInformation
                                owner={property.owner}
                                registeredAt={property.ownership?.registeredAt}
                                nominee={property.nomineePerson && property.nominee
                                    ? { name: property.nomineePerson.name, relation: property.nominee.nomineeRelation, relationName: property.nominee.nomineeRelationName }
                                    : undefined}
                                onEdit={canSell && can('customers:write') ? () => setOpenModal('editOwner') : undefined}
                            />
                        )}

                        {isOwned && (
                            <PaymentHistoryCard
                                payments={currentPayments}
                                installmentPlan={property.installmentPlan}
                                totalPaid={property.financialData?.totalPaid ?? 0}
                                pendingAmount={property.financialData?.pendingAmount ?? 0}
                                filter={paymentFilter}
                                onFilterChange={setPaymentFilter}
                                onAddPayment={can('payments:write') ? () => { setPaymentInitial(undefined); setOpenModal('addPayment'); } : undefined}
                                onConfirmPayment={can('payments:write') ? (paymentId) => confirmPayment.mutate(paymentId) : undefined}
                                confirmingId={confirmPayment.isPending ? confirmPayment.variables : undefined}
                                confirmError={confirmPayment.error ? errorMessage(confirmPayment.error) : null}
                                onSlip={can('payments:read') ? setSlipPayment : undefined}
                            />
                        )}

                        {property.schedule && property.schedule.length > 0 && (
                            <InstallmentScheduleCard schedule={property.schedule} />
                        )}

                        <SaleHistoryCard transfers={property.transfers} cancellations={property.cancellations} />
                    </div>

                    {/* Sidebar */}
                    <div className="space-y-6">
                        <QuickActionsCard
                            onAddPayment={isOwned && can('payments:write') ? () => { setPaymentInitial(undefined); setOpenModal('addPayment'); } : undefined}
                            onTransfer={isOwned && canSell ? () => setOpenModal('transfer') : undefined}
                            onUploadDocument={can('properties:write') ? () => setOpenModal('upload') : undefined}
                            onCancelSale={isOwned && canSell ? () => setOpenModal('cancelSale') : undefined}
                        />

                        <DuesCard
                            propertyId={property.id}
                            onReceive={can('payments:write')
                                ? (dues) => {
                                    setPaymentInitial({
                                        type: 'maintenance',
                                        amount: Number(dues.balance),
                                        description: dues.oldestUnpaid ? `Monthly dues from ${monthName(dues.oldestUnpaid)}` : 'Monthly dues',
                                    });
                                    setOpenModal('addPayment');
                                }
                                : undefined}
                        />

                        <DocumentsSection
                            documents={property.documents}
                            onSelect={setSelectedDocument}
                            onUpload={can('properties:write') ? () => setOpenModal('upload') : undefined}
                        />

                        <NotesSection
                            notes={property.notes}
                            onAddNote={can('properties:write') ? () => setOpenModal('addNote') : undefined}
                        />
                    </div>
                </div>
            </div>

            <SlipModal
                key={slipPayment?.id ?? 'none'}
                payment={slipPayment}
                propertyId={id}
                defaultEmail={property.owner?.email}
                canEmail={can('payments:write')}
                onClose={() => setSlipPayment(null)}
            />

            <PropertyActionModals
                property={property}
                isLoading={!!active?.isPending}
                error={active?.error ? errorMessage(active.error) : null}
                editPlotOpen={openModal === 'editPlot' || openModal === 'bookPlot'}
                editPlotMode={openModal === 'bookPlot' ? 'book' : 'edit'}
                onCloseEditPlot={closeModal}
                onSaveEditPlot={handleSaveEditPlot}
                editOwnerOpen={openModal === 'editOwner'}
                onCloseEditOwner={closeModal}
                onSaveEditOwner={handleSaveEditOwner}
                addPaymentOpen={openModal === 'addPayment'}
                addPaymentInitial={paymentInitial}
                onCloseAddPayment={closeModal}
                onSaveAddPayment={handleSaveAddPayment}
                addNoteOpen={openModal === 'addNote'}
                onCloseAddNote={closeModal}
                onSaveAddNote={handleSaveAddNote}
                transferOpen={openModal === 'transfer'}
                onCloseTransfer={closeModal}
                onSaveTransfer={handleSaveTransfer}
                cancelSaleOpen={openModal === 'cancelSale'}
                onCloseCancelSale={closeModal}
                onSaveCancelSale={handleSaveCancelSale}
                uploadOpen={openModal === 'upload'}
                onCloseUpload={closeModal}
                onSaveUpload={handleSaveUpload}
                selectedDocument={selectedDocument}
                onCloseDocument={closeDocument}
                onToggleShareDocument={can('properties:write')
                    ? (doc) => doc.id && shareDocument.mutate(
                        { id: doc.id, propertyId: id, sharedWithOwner: !doc.sharedWithOwner },
                        { onSuccess: (updated) => setSelectedDocument({ ...doc, sharedWithOwner: updated.sharedWithOwner }) },
                    )
                    : undefined}
                onDeleteDocument={can('properties:write')
                    ? (doc) => doc.id && deleteDocument.mutate({ id: doc.id, propertyId: id }, { onSuccess: closeDocument })
                    : undefined}
            />
        </DashboardLayout>
    );
};

export default PropertyDetailPage;
