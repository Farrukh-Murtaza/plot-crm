
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../../context/useTheme';
import { mockPlotDetail } from '../../../data';
import type { Document, Note, OwnerDetail, Payment, PropertyDetail as PropertyDetailData } from '../../../types';
import type { PaymentFilter } from '../../../constants/payment';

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
    const { theme, toggleTheme } = useTheme();
    const user = JSON.parse(localStorage.getItem('user') || '{}');

    // In a real app this comes from the API via the `:id` route param.
    // Kept as local state (rather than a static import) so edits made
    // through the modals below actually stick for the session.
    const [property, setProperty] = useState<PropertyDetailData>(mockPlotDetail);

    const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>('all');
    const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const [openModal, setOpenModal] = useState<ModalKey | null>(null);
    const closeModal = () => setOpenModal(null);

    const handleLogout = () => {
        localStorage.removeItem('user');
        navigate('/');
    };

    // ---------- Save handlers ----------
    // setTimeout simulates a network round-trip until a real API exists.

    const handleSaveEditPlot = (data: PropertyDetailData) => {
        setIsLoading(true);
        setTimeout(() => {
            setProperty(data);
            setIsLoading(false);
            closeModal();
        }, 500);
    };

    const handleSaveEditOwner = (data: OwnerDetail) => {
        setIsLoading(true);
        setTimeout(() => {
            setProperty((prev) => ({ ...prev, owner: data }));
            setIsLoading(false);
            closeModal();
        }, 500);
    };

    const handleSaveAddPayment = (data: Payment) => {
        setIsLoading(true);
        setTimeout(() => {
            const payment: Payment = {
                ...data,
                id: crypto.randomUUID(),
                receiptNo: data.receiptNo || `R-${Date.now()}`,
            };
            setProperty((prev) => {
                const totalPaid = data.status === 'paid' ? prev.totalPaid + data.amount : prev.totalPaid;
                const pendingAmount = Math.max(prev.pendingAmount - (data.status === 'paid' ? data.amount : 0), 0);
                return {
                    ...prev,
                    payments: [payment, ...prev.payments],
                    totalPaid,
                    pendingAmount,
                };
            });
            setIsLoading(false);
            closeModal();
        }, 500);
    };

    const handleSaveAddNote = (content: string) => {
        setIsLoading(true);
        setTimeout(() => {
            const note: Note = {
                id: crypto.randomUUID(),
                content,
                createdAt: new Date().toLocaleString('en-PK'),
                createdBy: user.email || 'Admin',
            };
            setProperty((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
            setIsLoading(false);
            closeModal();
        }, 500);
    };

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

                        <OwnerInformation
                            owner={property.owner}
                            onEdit={() => setOpenModal('editOwner')}
                        />

                        <PaymentHistoryCard
                            payments={property.payments}
                            installmentPlan={property.installmentPlan}
                            totalPaid={property.totalPaid}
                            pendingAmount={property.pendingAmount}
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
