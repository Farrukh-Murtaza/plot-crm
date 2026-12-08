-- AlterTable
ALTER TABLE "journal_entries" ADD COLUMN     "checkedAt" TIMESTAMP(3),
ADD COLUMN     "checkedBy" TEXT;

-- AlterTable
ALTER TABLE "journal_lines" ADD COLUMN     "vendorId" TEXT;

-- CreateIndex
CREATE INDEX "journal_lines_vendorId_idx" ON "journal_lines"("vendorId");

-- AddForeignKey
ALTER TABLE "journal_lines" ADD CONSTRAINT "journal_lines_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

