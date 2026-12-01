import type {
    Payment,
    Person,
    Property,
    PropertyDetail,
    PropertyFinancialData,
    InstallmentPlan,
    PropertyNominee,
    PropertyOwnership,
} from "../types/types";

/* -------------------------------------------------------------------------- */
/*                                   PEOPLE                                   */
/* -------------------------------------------------------------------------- */

export const mockPeople: Person[] = [
    {
        id: "person-1",
        title: "Mr.",
        name: "Ahmad Khan",
        cnic: "12345-6789012-3",
        fatherHusband: "father",
        fatherHusbandName: "Muhammad Khan",
        phone: "+92 300 1234567",
        whatsapp: "+92 300 1234567",
        email: "ahmad.khan@example.com",
        occupation: "Business Owner",
        address: "House #123, Street #4, Phase 1, Royal Enclave, Okara",
    },
    {
        id: "person-2",
        title: "Mrs.",
        name: "Fatima Ahmad",
        cnic: "12345-6789012-4",
        fatherHusband: "husband",
        fatherHusbandName: "Ahmad Khan",
        phone: "+92 300 7654321",
        whatsapp: "+92 300 7654321",
        email: "fatima@example.com",
        occupation: "Housewife",
        address: "Okara Bypass, Multan",
    },
    {
        id: "person-3",
        title: "Ms.",
        name: "Fatima Ali",
        cnic: "12345-6789012-5",
        fatherHusband: "father",
        fatherHusbandName: "Ali Hassan",
        phone: "+92 321 7654321",
        whatsapp: "+92 321 7654321",
        email: "fatima@example.com",
        occupation: "Teacher",
        address: "House #45, Block A, Okara",
    },
    {
        id: "person-4",
        title: "Mr.",
        name: "Usman Shah",
        cnic: "12345-6789012-6",
        fatherHusband: "father",
        fatherHusbandName: "Rashid Shah",
        phone: "+92 333 9876543",
        whatsapp: "+92 333 9876543",
        email: "usman@example.com",
        occupation: "Private Employee",
        address: "Street #8, Block B, Okara",
    },
    {
        id: "person-5",
        title: "Mr.",
        name: "Imran Ali",
        cnic: "12345-6789012-7",
        fatherHusband: "father",
        fatherHusbandName: "Khalid Ali",
        phone: "+92 345 5556666",
        whatsapp: "+92 345 5556666",
        email: "imran@example.com",
        occupation: "Business Owner",
        address: "House #78, Phase 2, Okara",
    },
    {
        id: "person-6",
        title: "Dr.",
        name: "Sana Khan",
        cnic: "12345-6789012-8",
        fatherHusband: "father",
        fatherHusbandName: "Ahmed Khan",
        phone: "+92 312 3334444",
        whatsapp: "+92 312 3334444",
        email: "sana@example.com",
        occupation: "Doctor",
        address: "House #90, Street #2, Okara",
    },
    {
        id: "person-7",
        title: "Mr.",
        name: "Ali Raza",
        cnic: "12345-6789012-9",
        fatherHusband: "father",
        fatherHusbandName: "Raza Ahmed",
        phone: "+92 312 7778888",
        whatsapp: "+92 312 7778888",
        email: "ali@example.com",
        occupation: "Engineer",
        address: "House #22, Block B, Okara",
    },
    {
        id: "person-8",
        title: "Ms.",
        name: "Ayesha Malik",
        cnic: "12345-6789012-0",
        fatherHusband: "father",
        fatherHusbandName: "Malik Ahmed",
        phone: "+92 333 9990000",
        whatsapp: "+92 333 9990000",
        email: "ayesha@example.com",
        occupation: "Salaried Professional",
        address: "House #15, Block B, Okara",
    },
];

/* -------------------------------------------------------------------------- */
/*                                  PROPERTIES                                */
/* -------------------------------------------------------------------------- */

export const mockProperties: Property[] = [
    {
        id: "1",
        number: "1",
        size: "10",
        block: "A",
        street: "1",
        status: "available",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "2",
        number: "2",
        size: "10",
        block: "A",
        street: "1",
        status: "sold",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "3",
        number: "3",
        size: "12",
        block: "A",
        street: "1",
        status: "reserved",
        dimensions: {
            width: 36,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "4",
        number: "4",
        size: "10",
        block: "A",
        street: "1",
        status: "pending",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "5",
        number: "5",
        size: "8",
        block: "A",
        street: "2",
        status: "available",
        dimensions: {
            width: 24,
            length: 40,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "6",
        number: "6",
        size: "10",
        block: "A",
        street: "2",
        status: "sold",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "7",
        number: "7",
        size: "10",
        block: "A",
        street: "2",
        status: "available",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "8",
        number: "8",
        size: "12",
        block: "A",
        street: "2",
        status: "reserved",
        dimensions: {
            width: 36,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "9",
        number: "9",
        size: "10",
        block: "B",
        street: "1",
        status: "available",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "10",
        number: "10",
        size: "10",
        block: "B",
        street: "1",
        status: "sold",
        dimensions: {
            width: 30,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "11",
        number: "11",
        size: "12",
        block: "B",
        street: "2",
        status: "available",
        dimensions: {
            width: 36,
            length: 50,
        },
        isParkFace: false,
        isCorner: false,
    },
    {
        id: "12",
        number: "12",
        size: "8",
        block: "B",
        street: "2",
        status: "pending",
        dimensions: {
            width: 24,
            length: 40,
        },
        isParkFace: false,
        isCorner: false,
    },
];

/* -------------------------------------------------------------------------- */
/*                              PROPERTY OWNERSHIP                            */
/* -------------------------------------------------------------------------- */

export const mockPropertyOwnerships: PropertyOwnership[] = [
    {
        id: "ownership-2",
        propertyId: "2",
        personId: "person-1",
        registeredAt: "2024-01-15",
    },
    {
        id: "ownership-3",
        propertyId: "3",
        personId: "person-3",
        registeredAt: "2024-02-10",
    },
    {
        id: "ownership-4",
        propertyId: "4",
        personId: "person-4",
        registeredAt: "2024-03-05",
    },
    {
        id: "ownership-6",
        propertyId: "6",
        personId: "person-5",
        registeredAt: "2024-01-20",
    },
    {
        id: "ownership-8",
        propertyId: "8",
        personId: "person-6",
        registeredAt: "2024-02-25",
    },
    {
        id: "ownership-10",
        propertyId: "10",
        personId: "person-7",
        registeredAt: "2024-03-10",
    },
    {
        id: "ownership-12",
        propertyId: "12",
        personId: "person-8",
        registeredAt: "2024-03-20",
    },
];

/* -------------------------------------------------------------------------- */
/*                              PROPERTY NOMINEES                             */
/* -------------------------------------------------------------------------- */

export const mockPropertyNominees: PropertyNominee[] = [
    {
        id: "nominee-2",
        propertyId: "2",
        ownerPersonId: "person-1",
        nomineePersonId: "person-2",
        nomineeRelation: "W/O",
        nomineeRelationName: "Ahmad Khan",
        createdAt: "2024-01-15",
    },
];

/* -------------------------------------------------------------------------- */
/*                                  PAYMENTS                                  */
/* -------------------------------------------------------------------------- */

export const mockPayments: Payment[] = [
    {
        id: "p1",
        propertyId: "2",
        date: "2024-01-15",
        description: "Booking Fee",
        receiptNo: "R-2024-001",
        amount: 250000,
        type: "booking" as const,
        status: "paid" as const,
        method: "cash" as const,
        notes: "Initial booking fee paid in cash",
    },
    {
        id: "p2",
        propertyId: "2",
        date: "2024-02-01",
        description: "1st Installment",
        receiptNo: "R-2024-015",
        amount: 250000,
        type: "installment" as const,
        status: "paid" as const,
        method: "bank_transfer" as const,
        notes: "Transferred via HBL",
    },
    {
        id: "p3",
        propertyId: "2",
        date: "2024-03-01",
        description: "2nd Installment",
        receiptNo: "R-2024-032",
        amount: 250000,
        type: "installment" as const,
        status: "paid" as const,
        method: "cheque" as const,
        notes: "Cheque #123456",
    },
    {
        id: "p4",
        propertyId: "2",
        date: "2024-04-01",
        description: "3rd Installment",
        receiptNo: "R-2024-048",
        amount: 250000,
        type: "installment" as const,
        status: "pending" as const,
        method: "online" as const,
        notes: "Pending - Due date 2024-04-15",
    },
    {
        id: "p5",
        propertyId: "2",
        date: "2024-05-01",
        description: "4th Installment",
        receiptNo: "R-2024-063",
        amount: 250000,
        type: "installment" as const,
        status: "overdue" as const,
        method: "bank_transfer" as const,
        notes: "Overdue - Payment not received",
    },
    {
        id: "p6",
        propertyId: "2",
        date: "2024-06-01",
        description: "5th Installment",
        receiptNo: "R-2024-078",
        amount: 250000,
        type: "installment" as const,
        status: "pending" as const,
        method: "cash" as const,
        notes: "Pending",
    },
    {
        id: "p7",
        propertyId: "2",
        date: "2024-01-20",
        description: "Development Charges",
        receiptNo: "R-2024-009",
        amount: 100000,
        type: "other" as const,
        status: "paid" as const,
        method: "bank_transfer" as const,
        notes: "Development charges for plot",
    },
    {
        id: "p8",
        propertyId: "2",
        date: "2024-02-15",
        description: "Late Payment Penalty",
        receiptNo: "R-2024-022",
        amount: 25000,
        type: "penalty" as const,
        status: "paid" as const,
        method: "cash" as const,
        notes: "Penalty for late installment #2",
    },
];

/* -------------------------------------------------------------------------- */
/*                                DOCUMENTS                                   */
/* -------------------------------------------------------------------------- */

export const mockDocuments = [
    {
        id: "doc-1",
        propertyId: "2",
        name: "CNIC Copy",
        type: "Identity",
        uploadedAt: "2024-01-15",
        url: "#",
    },
    {
        id: "doc-2",
        propertyId: "2",
        name: "Booking Form",
        type: "Application",
        uploadedAt: "2024-01-15",
        url: "#",
    },
    {
        id: "doc-3",
        propertyId: "2",
        name: "Sale Agreement",
        type: "Legal",
        uploadedAt: "2024-02-01",
        url: "#",
    },
    {
        id: "doc-4",
        propertyId: "2",
        name: "Payment Receipt #R-2024-001",
        type: "Receipt",
        uploadedAt: "2024-01-15",
        url: "#",
    },
];

/* -------------------------------------------------------------------------- */
/*                                   NOTES                                    */
/* -------------------------------------------------------------------------- */

export const mockNotes = [
    {
        id: "n1",
        propertyId: "2",
        content:
            "Customer visited site with family. Very interested in corner plot.",
        createdAt: "2024-01-10 14:30",
        createdBy: "Admin",
    },
    {
        id: "n2",
        propertyId: "2",
        content: "Booking fee paid. Agreement signed.",
        createdAt: "2024-01-15 11:00",
        createdBy: "Admin",
    },
    {
        id: "n3",
        propertyId: "2",
        content:
            "Requested to extend installment deadline by 15 days.",
        createdAt: "2024-03-20 09:15",
        createdBy: "Sales Team",
    },
];

/* -------------------------------------------------------------------------- */
/*                            INSTALLMENT PLANS                               */
/* -------------------------------------------------------------------------- */

export const mockInstallmentPlans: InstallmentPlan[] = [
    {
        id: "plan-2",
        propertyId: "2",
        totalInstallments: 10,
        installmentAmount: 250000,
        installmentType: "monthly" as const,
        planYears: 0,
        planStartDate: "2024-01-15",
        paidInstallments: 3,
        pendingInstallments: 7,
        nextDueDate: "2024-07-01",
        nextDueAmount: 250000,
    },
];

/* -------------------------------------------------------------------------- */
/*                         PROPERTY FINANCIAL DETAILS                         */
/* -------------------------------------------------------------------------- */

export const mockPropertyFinancialData: PropertyFinancialData[] = [
    {
        propertyId: "2",
        ratePerMarla: 250000,
        totalAmount: 2500000,
        downPayment: 0,
        totalPaid: 1125000,
        pendingAmount: 1375000,
        parkFaceCharges: 10,
        cornerCharges: 0,
        bookingDate: "2024-01-15",
        possessionDate: "2024-06-15",
    },
];

/* -------------------------------------------------------------------------- */
/*                        PROPERTY DETAIL BUILDER                             */
/* -------------------------------------------------------------------------- */

/**
 * Builds the complete PropertyDetail from the normalized mock data.
 *
 * This intentionally resolves:
 *
 * Property
 *    ↓
 * PropertyOwnership
 *    ↓
 * Person
 *
 * and:
 *
 * PropertyNominee
 *    ↓
 * nomineePersonId
 *    ↓
 * Person
 */
export const getPropertyDetail = (
    propertyId: string
): PropertyDetail | undefined => {
    const property = mockProperties.find(
        (item) => item.id === propertyId
    );

    if (!property) {
        return undefined;
    }

    const ownership =
        mockPropertyOwnerships.find(
            (item) => item.propertyId === propertyId
        ) ?? null;

    const nominee =
        mockPropertyNominees.find(
            (item) => item.propertyId === propertyId
        ) ?? undefined;

    const payments = mockPayments.filter(
        (payment) => payment.propertyId === propertyId
    );

    const documents = mockDocuments.filter(
        (document) => document.propertyId === propertyId
    );

    const notes = mockNotes.filter(
        (note) => note.propertyId === propertyId
    );

    const installmentPlan =
        mockInstallmentPlans.find(
            (plan) => plan.propertyId === propertyId
        ) ?? undefined;

    const financialData =
        mockPropertyFinancialData.find(
            (item) => item.propertyId === propertyId
        );

    const owner = ownership
        ? mockPeople.find((person) => person.id === ownership.personId)
        : undefined;

    const nomineePerson = nominee
        ? mockPeople.find((person) => person.id === nominee.nomineePersonId)
        : undefined;

    return {
        ...property,
        ownership: ownership ?? undefined,
        owner,
        nominee,
        nomineePerson,
        payments,
        documents,
        notes,
        installmentPlan,
        financialData: financialData,
    };
};

/* -------------------------------------------------------------------------- */
/*                         ALL PROPERTY DETAILS                               */
/* -------------------------------------------------------------------------- */

export const getAllPropertyDetails = (): PropertyDetail[] => {
    return mockProperties
        .map((property) => getPropertyDetail(property.id))
        .filter(
            (property): property is PropertyDetail =>
                property !== undefined
        );
};
