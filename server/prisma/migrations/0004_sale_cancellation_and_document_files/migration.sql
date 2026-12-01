-- AlterEnum
ALTER TYPE "JournalSource" ADD VALUE 'CANCELLATION';

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "mimeType" TEXT,
ADD COLUMN     "size" INTEGER,
ADD COLUMN     "uploadedBy" TEXT;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "cancellationId" TEXT;

-- CreateTable
CREATE TABLE "property_cancellations" (
    "id" TEXT NOT NULL,
    "propertyId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "cancelledAt" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "totalAmount" DECIMAL(14,2),
    "paidAmount" DECIMAL(14,2) NOT NULL,
    "deduction" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refundAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "refundMethod" "PaymentMethod",
    "refundReference" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "property_cancellations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_files" (
    "documentId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "document_files_pkey" PRIMARY KEY ("documentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "property_cancellations_journalEntryId_key" ON "property_cancellations"("journalEntryId");

-- CreateIndex
CREATE INDEX "property_cancellations_propertyId_idx" ON "property_cancellations"("propertyId");

-- CreateIndex
CREATE INDEX "property_cancellations_personId_idx" ON "property_cancellations"("personId");

-- CreateIndex
CREATE INDEX "payments_cancellationId_idx" ON "payments"("cancellationId");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_cancellationId_fkey" FOREIGN KEY ("cancellationId") REFERENCES "property_cancellations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_cancellations" ADD CONSTRAINT "property_cancellations_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_cancellations" ADD CONSTRAINT "property_cancellations_personId_fkey" FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_cancellations" ADD CONSTRAINT "property_cancellations_journalEntryId_fkey" FOREIGN KEY ("journalEntryId") REFERENCES "journal_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "property_cancellations" ADD CONSTRAINT "property_cancellations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_files" ADD CONSTRAINT "document_files_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

