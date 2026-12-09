import { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Ban, Edit, Home, Printer, Upload } from 'lucide-react';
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

import { PropertyHeader, type MenuAction } from './PropertyHeader';
import { PropertyTabs, type TabDef } from './PropertyTabs';
import { OwnerInformation } from './OwnerInformation';
import { PaymentHistoryCard } from './PaymentSection/PaymentHistoryCard';
import { InstallmentScheduleCard } from './InstallmentScheduleCard';
import { DocumentsSection } from './DocumentsSection';
import { NotesSection } from './NotesSection';
import { PropertyActionModals } from './PropertyActionModals';
import { SaleHistoryCard } from './SaleHistoryCard';
import { DuesCard } from './DuesCard';
import { SlipModal } from './PaymentSection/SlipModal';
import { PaymentActionsModal } from './PaymentSection/PaymentActionsModal';
import { formatAmount, monthName } from '../../../utils/accounting';
import { usePlotDues } from '../../../api/society';

type ModalKey = 'editPlot' | 'bookPlot' | 'editOwner' | 'addPayment' | 'addNote' | 'transfer' | 'cancelSale' | 'upload';

export const PropertyDetailPage = () => {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { can } = useAuth();

    const { data: property, isLoading, error: loadError } = usePropertyDetail(id);
    const { data: dues } = usePlotDues(id);
    // The open tab lives in the address (?tab=schedule), so refresh and shared links keep it.
    const [searchParams, setSearchParams] = useSearchParams();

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
    const [managePayment, setManagePayment] = useState<Payment | null>(null);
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

    const openAddPayment = () => { setPaymentInitial(undefined); setOpenModal('addPayment'); };
    const hasDues = !!dues && (dues.months.length > 0 || Number(dues.paid) > 0);
    const duesOwed = Number(dues?.balance ?? 0);
    const schedule = property.schedule ?? [];

    const tabs: TabDef[] = [
        ...(isOwned ? [{ id: 'payments', label: 'Payments', badge: currentPayments.length }] : []),
        ...(schedule.length ? [{ id: 'schedule', label: 'Installment Schedule', badge: schedule.length }] : []),
        ...(hasDues ? [{ id: 'dues', label: 'Monthly Dues', badge: duesOwed > 0 ? formatAmount(duesOwed) : undefined, warn: duesOwed > 0 }] : []),
        ...(property.owner ? [{ id: 'owner', label: 'Owner & Nominee' }] : []),
        { id: 'documents', label: 'Documents', badge: property.documents.length },
        { id: 'notes', label: 'Notes', badge: property.notes.length },
        ...((property.transfers?.length || property.cancellations?.length)
            ? [{ id: 'history', label: 'Sale History', badge: (property.transfers?.length ?? 0) + (property.cancellations?.length ?? 0) }]
            : []),
    ];
    const requested = searchParams.get('tab');
    const tab = tabs.find((t) => t.id === requested)?.id ?? tabs[0]!.id;
    const selectTab = (next: string) => setSearchParams((prev) => {
        const params = new URLSearchParams(prev);
        params.set('tab', next);
        return params;
    }, { replace: true });

    const more: MenuAction[] = [
        ...(canSell && isOwned ? [{ label: 'Edit Price / Plan', icon: Edit, onClick: () => setOpenModal('editPlot') }] : []),
        ...(can('properties:write') ? [{ label: 'Upload Document', icon: Upload, onClick: () => setOpenModal('upload') }] : []),
        { label: 'Print this page', icon: Printer, onClick: () => window.print() },
        ...(can('sales:cancel') && isOwned ? [{ label: 'Cancel Booking', icon: Ban, onClick: () => setOpenModal('cancelSale'), danger: true }] : []),
    ];

    return (
        <DashboardLayout
            title={`Property #${property.number} Details`}
            icon={Home}
        >
            <div className="space-y-5">
                <PropertyHeader
                    property={property}
                    onBook={canSell && property.status === 'available' ? () => setOpenModal('bookPlot') : undefined}
                    onAddPayment={isOwned && can('payments:write') ? openAddPayment : undefined}
                    onTransfer={isOwned && canSell ? () => setOpenModal('transfer') : undefined}
                    statementHref={isOwned && can('payments:read') ? `/properties/${id}/statement` : undefined}
                    more={more}
                />

                <PropertyTabs tabs={tabs} active={tab} onChange={selectTab} />

                <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                    {tab === 'payments' && (
                        <PaymentHistoryCard
                            expanded
                            payments={currentPayments}
                            installmentPlan={property.installmentPlan}
                            totalPaid={property.financialData?.totalPaid ?? 0}
                            pendingAmount={property.financialData?.pendingAmount ?? 0}
                            filter={paymentFilter}
                            onFilterChange={setPaymentFilter}
                            onAddPayment={can('payments:write') ? openAddPayment : undefined}
                            onConfirmPayment={can('payments:write') ? (paymentId) => confirmPayment.mutate(paymentId) : undefined}
                            confirmingId={confirmPayment.isPending ? confirmPayment.variables : undefined}
                            confirmError={confirmPayment.error ? errorMessage(confirmPayment.error) : null}
                            onSlip={can('payments:read') ? setSlipPayment : undefined}
                            onManage={can('payments:write') || can('payments:edit') || can('payments:void') ? setManagePayment : undefined}
                        />
                    )}

                    {tab === 'schedule' && <InstallmentScheduleCard expanded schedule={schedule} />}

                    {tab === 'dues' && (
                        <DuesCard
                            expanded
                            propertyId={property.id}
                            onReceive={can('payments:write')
                                ? (d) => {
                                    setPaymentInitial({
                                        type: 'maintenance',
                                        amount: Number(d.balance),
                                        description: d.oldestUnpaid ? `Monthly dues from ${monthName(d.oldestUnpaid)}` : 'Monthly dues',
                                    });
                                    setOpenModal('addPayment');
                                }
                                : undefined}
                        />
                    )}

                    {tab === 'owner' && property.owner && (
                        <OwnerInformation
                            owner={property.owner}
                            registeredAt={property.ownership?.registeredAt}
                            nominee={property.nomineePerson && property.nominee
                                ? { name: property.nomineePerson.name, relation: property.nominee.nomineeRelation, relationName: property.nominee.nomineeRelationName }
                                : undefined}
                            onEdit={canSell && can('customers:write') ? () => setOpenModal('editOwner') : undefined}
                        />
                    )}

                    {tab === 'documents' && (
                        <DocumentsSection
                            expanded
                            documents={property.documents}
                            onSelect={setSelectedDocument}
                            onUpload={can('properties:write') ? () => setOpenModal('upload') : undefined}
                        />
                    )}

                    {tab === 'notes' && (
                        <NotesSection
                            expanded
                            notes={property.notes}
                            onAddNote={can('properties:write') ? () => setOpenModal('addNote') : undefined}
                        />
                    )}

                    {tab === 'history' && <SaleHistoryCard transfers={property.transfers} cancellations={property.cancellations} />}
                </div>
            </div>

            <PaymentActionsModal key={managePayment?.id ?? 'none'} payment={managePayment} onClose={() => setManagePayment(null)} />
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
