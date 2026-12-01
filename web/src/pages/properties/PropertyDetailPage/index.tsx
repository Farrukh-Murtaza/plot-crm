import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Home, Printer } from 'lucide-react';
import { useAuth } from '../../../auth/useAuth';
import { errorMessage } from '../../../api/client';
import {
    useAddNote,
    useAddPayment,
    useBookProperty,
    useConfirmPayment,
    usePropertyDetail,
    useSaveOwner,
    useUpdateSaleTerms,
} from '../../../api/queries';
import { toPersonInput } from '../../../api/mappers';
import type { BookingInput, SaleTerms } from '../../../api/types';
import type { Document, NewPayment, OwnerEditData } from '../../../types/types';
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

type ModalKey = 'editPlot' | 'bookPlot' | 'editOwner' | 'addPayment' | 'addNote';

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

    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
    const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
    const [openModal, setOpenModal] = useState<ModalKey | null>(null);

    const mutations = { editPlot: updateTerms, bookPlot: bookProperty, editOwner: saveOwner, addPayment, addNote };
    const active = openModal ? mutations[openModal] : null;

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

    return (
        <DashboardLayout
            title={`Property #${property.number} Details`}
            icon={Home}
            onBack={() => navigate(-1)}
            actions={
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="p-2 rounded-lg hover:bg-muted transition-colors"
                    aria-label="Print property details"
                    title="Print"
                >
                    <Printer size={18} className="text-muted-foreground" />
                </button>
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
                                payments={property.payments}
                                installmentPlan={property.installmentPlan}
                                totalPaid={property.financialData?.totalPaid ?? 0}
                                pendingAmount={property.financialData?.pendingAmount ?? 0}
                                filter={paymentFilter}
                                onFilterChange={setPaymentFilter}
                                onAddPayment={can('payments:write') ? () => setOpenModal('addPayment') : undefined}
                                onConfirmPayment={can('payments:write') ? (paymentId) => confirmPayment.mutate(paymentId) : undefined}
                                confirmingId={confirmPayment.isPending ? confirmPayment.variables : undefined}
                                confirmError={confirmPayment.error ? errorMessage(confirmPayment.error) : null}
                            />
                        )}

                        {property.schedule && property.schedule.length > 0 && (
                            <InstallmentScheduleCard schedule={property.schedule} />
                        )}
                    </div>

                    {/* Sidebar */}
                    <div className="space-y-6">
                        {isOwned && can('payments:write') && (
                            <QuickActionsCard onAddPayment={() => setOpenModal('addPayment')} />
                        )}

                        <DocumentsSection
                            documents={property.documents}
                            onSelect={setSelectedDocument}
                        />

                        <NotesSection
                            notes={property.notes}
                            onAddNote={can('properties:write') ? () => setOpenModal('addNote') : undefined}
                        />
                    </div>
                </div>
            </div>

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
                onCloseAddPayment={closeModal}
                onSaveAddPayment={handleSaveAddPayment}
                addNoteOpen={openModal === 'addNote'}
                onCloseAddNote={closeModal}
                onSaveAddNote={handleSaveAddNote}
                selectedDocument={selectedDocument}
                onCloseDocument={() => setSelectedDocument(null)}
            />
        </DashboardLayout>
    );
};

export default PropertyDetailPage;
