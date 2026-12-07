-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE 'void';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "bounced" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "chequeClearEntryId" TEXT,
ADD COLUMN     "chequeClearedAt" DATE,
ADD COLUMN     "voidReason" TEXT,
ADD COLUMN     "voidedAt" TIMESTAMP(3),
ADD COLUMN     "voidedBy" TEXT;

-- AlterTable
ALTER TABLE "property_financials" ADD COLUMN     "priceIsAgreed" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "payments_chequeClearEntryId_key" ON "payments"("chequeClearEntryId");


-- Every sale on file so far came from the client's audit book with a lump-sum
-- price; keep those totals when the terms are edited.
UPDATE "property_financials" SET "priceIsAgreed" = true;
