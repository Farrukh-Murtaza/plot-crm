
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTheme } from '../../../context/useTheme';
import {
    useProperty
} from '../../../data/store';
import type { Document, NewPayment, OwnerEditData, PropertyDetail as PropertyDetailData } from '../../../types/types';
import type { PaymentFilter } from '../../../constants/payment';
import { nomineeToPerson } from '../../../utils/person';
import { Button } from '../../../components/ui';

import { PropertyHeader } from './PropertyHeader';
import { PropertyOverview } from './PropertyOverview';
import { OwnerInformation } from './OwnerInformation';
import { PaymentHistoryCard } from './PaymentSection/PaymentHistoryCard';
import { QuickActionsCard } from '../PropertyDetailPage/QuickActionsButton';
import { DocumentsSection } from './DocumentsSection';
import { NotesSection } from './NotesSection';
import { PropertyActionModals } from './PropertyActionModals';

type ModalKey = 'editPlot' | 'editOwner' | 'addPayment' | 'addNote';

export const PropertyDetailPage = () => {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { theme, toggleTheme } = useTheme();
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    // Read from the shared store so edits stick and show up on other pages.
    const property = useProperty(id);

    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
    const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const [openModal, setOpenModal] = useState<ModalKey | null>(null);
    const closeModal = () => setOpenModal(null);

    const handleLogout = () => {
        localStorage.removeItem('user');
        navigate('/');
    };

    if (!property) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
                <p className="text-lg text-foreground">Property not found.</p>
                <Button onClick={() => navigate('/properties')}>Back to Properties</Button>
            </div>
        );
    }

    // ---------- Save handlers ----------
    // setTimeout simulates a network round-trip until a real API exists.

    const commit = (update: (prev: PropertyDetailData) => PropertyDetailData) => {
        setIsLoading(true);
        setTimeout(() => {
            saveProperty(update(property));
            setIsLoading(false);
            closeModal();
        }, 500);
    };

    const handleSaveEditPlot = (data: PropertyDetailData) => commit(() => data);

    const handleSaveEditOwner = ({ owner, registeredAt, nominee }: OwnerEditData) =>
        commit((prev) => {
            const ownerId = owner.id ?? crypto.randomUUID();
            const nomineePerson = nominee?.person.name.trim()
                ? { ...nomineeToPerson(nominee), id: nominee.person.id ?? crypto.randomUUID() }
                : undefined;

            return {
                ...prev,
                owner: { ...owner, id: ownerId },
                ownership: {
                    id: prev.ownership?.id ?? crypto.randomUUID(),
                    propertyId: prev.id,
                    personId: ownerId,
                    registeredAt: registeredAt || prev.ownership?.registeredAt || new Date().toISOString().slice(0, 10),
                },
                nomineePerson,
                nominee: nominee && nomineePerson
                    ? {
                        id: prev.nominee?.id ?? crypto.randomUUID(),
                        propertyId: prev.id,
                        ownerPersonId: ownerId,
                        nomineePersonId: nomineePerson.id!,
                        nomineeRelation: nominee.relation,
                        nomineeRelationName: nominee.relationName,
                        createdAt: prev.nominee?.createdAt ?? new Date().toISOString().slice(0, 10),
                    }
                    : undefined,
            };
        });

    const handleSaveAddPayment = (data: NewPayment) =>
        commit((prev) => {
            const paidAmount = data.status === 'paid' ? data.amount : 0;
            const finance = prev.financialData;
            return {
                ...prev,
                payments: [
                    {
                        ...data,
                        id: crypto.randomUUID(),
                        propertyId: prev.id,
                        receiptNo: data.receiptNo || `R-${Date.now()}`,
                    },
                    ...prev.payments,
                ],
                financialData: finance && {
                    ...finance,
                    totalPaid: (finance.totalPaid ?? 0) + paidAmount,
                    pendingAmount: Math.max((finance.pendingAmount ?? 0) - paidAmount, 0),
                },
            };
        });

    const handleSaveAddNote = (content: string) =>
        commit((prev) => ({
            ...prev,
            notes: [
                {
                    id: crypto.randomUUID(),
                    propertyId: prev.id,
                    content,
                    createdAt: new Date().toLocaleString('en-PK'),
                    createdBy: user.email || 'Admin',
                },
                ...prev.notes,
            ],
        }));

    return (
        <div className="min-h-screen bg-background">
            <PropertyHeader
                propertyNumber={property.number}
                userEmail={user.email}
                theme={theme}
                onBack={() => navigate(-1)}
                onToggleTheme={toggleTheme}
                onPrint={() => window.print()}
                onLogout={handleLogout}
            />

            <main className="container mx-auto px-4 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Main Column */}
                    <div className="lg:col-span-2 space-y-6">
                        <PropertyOverview
                            property={property}
                            onEdit={() => setOpenModal('editPlot')}
                        />

                        {property.owner && (
                            <OwnerInformation
                                owner={property.owner}
                                registeredAt={property.ownership?.registeredAt}
                                onEdit={() => setOpenModal('editOwner')}
                            />
                        )}

                        <PaymentHistoryCard
                            payments={property.payments}
                            installmentPlan={property.installmentPlan}
                            totalPaid={property.financialData?.totalPaid ?? 0}
                            pendingAmount={property.financialData?.pendingAmount ?? 0}
                            filter={paymentFilter}
                            onFilterChange={setPaymentFilter}
                            onAddPayment={() => setOpenModal('addPayment')}
                        />
                    </div>

                    {/* Sidebar */}
                    <div className="space-y-6">
                        <QuickActionsCard
                            onAddPayment={() => setOpenModal('addPayment')}
                        />

                        <DocumentsSection
                            documents={property.documents}
                            onSelect={setSelectedDocument}
                        />

                        <NotesSection
                            notes={property.notes}
                            onAddNote={() => setOpenModal('addNote')}
                        />
                    </div>
                </div>
            </main>

            <PropertyActionModals
                property={property}
                isLoading={isLoading}
                editPlotOpen={openModal === 'editPlot'}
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
        </div>
    );
};

export default PropertyDetailPage;
