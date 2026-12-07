-- AlterEnum
ALTER TYPE "JournalSource" ADD VALUE 'MERGE';

-- AlterTable
ALTER TABLE "people" ADD COLUMN     "mergedIntoId" TEXT;

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT NOT NULL,
    "method" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "details" JSONB,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_reports" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "createdById" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "saved_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entityId_idx" ON "audit_logs"("entity", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_userId_idx" ON "audit_logs"("userId");


-- The reports every browser used to start with.
INSERT INTO "saved_reports" ("id", "name", "type", "config", "updatedAt") VALUES
    ('report-1', 'All payments received', 'payments', '{}', CURRENT_TIMESTAMP),
    ('report-2', 'Property inventory', 'inventory', '{"propertyStatus":"all"}', CURRENT_TIMESTAMP),
    ('report-3', 'Customer balances', 'customers', '{}', CURRENT_TIMESTAMP),
    ('report-4', 'Installments due', 'installments', '{}', CURRENT_TIMESTAMP);
