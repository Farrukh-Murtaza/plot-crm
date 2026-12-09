-- Roles the admin manages, edit-with-history links, and void for bills.

-- CreateEnum
CREATE TYPE "RoleKind" AS ENUM ('STAFF', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "BillStatus" AS ENUM ('ACTIVE', 'VOID');

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "kind" "RoleKind" NOT NULL DEFAULT 'STAFF',
    "permissions" TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- Ready-made roles
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_admin', 'admin', 'Admin', 'Can do everything. Cannot be changed.', 'STAFF', ARRAY['dashboard:view','dashboard:money','customers:read','customers:write','customers:merge','customers:delete','properties:read','properties:write','sales:write','sales:cancel','payments:read','payments:write','payments:edit','payments:void','expenses:read','expenses:write','expenses:edit','expenses:void','vendors:manage','journal:read','journal:write','journal:edit','journal:reverse','journal:check','accounts:read','accounts:write','periods:manage','billing:write','projects:write','reports:portfolio','reports:trial-balance','reports:income-statement','reports:balance-sheet','reports:export','website:manage','enquiries:manage','users:manage','roles:manage','settings:manage','audit:read']::TEXT[], true, CURRENT_TIMESTAMP);
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_accountant', 'accountant', 'Accountant', 'Day-to-day accounts: payments, expenses, vouchers, ledgers and reports.', 'STAFF', ARRAY['dashboard:view','dashboard:money','customers:read','properties:read','payments:read','payments:write','payments:void','expenses:read','expenses:write','vendors:manage','journal:read','journal:write','journal:reverse','journal:check','accounts:read','billing:write','reports:portfolio','reports:trial-balance','reports:income-statement','reports:balance-sheet','reports:export','enquiries:manage']::TEXT[], false, CURRENT_TIMESTAMP);
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_cashier', 'cashier', 'Cashier / Receptionist', 'Takes payments at the counter and prints receipts.', 'STAFF', ARRAY['dashboard:view','customers:read','properties:read','payments:read','payments:write']::TEXT[], false, CURRENT_TIMESTAMP);
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_sales', 'sales', 'Sales / Dealer', 'Customers, plot availability, bookings and sales.', 'STAFF', ARRAY['dashboard:view','customers:read','customers:write','properties:read','sales:write','payments:read','enquiries:manage']::TEXT[], false, CURRENT_TIMESTAMP);
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_viewer', 'viewer', 'Viewer', 'Looks only. Sees the reports the admin ticks.', 'STAFF', ARRAY['dashboard:view','customers:read','properties:read','payments:read','expenses:read','journal:read','accounts:read']::TEXT[], false, CURRENT_TIMESTAMP);
INSERT INTO "roles" ("id","key","name","description","kind","permissions","isSystem","updatedAt") VALUES ('role_customer', 'customer', 'Customer', 'Customer portal: own plots, payments and receipts only.', 'CUSTOMER', ARRAY['portal:self']::TEXT[], true, CURRENT_TIMESTAMP);

-- Move every user from the old enum to a role
ALTER TABLE "users" ADD COLUMN "roleId" TEXT;
UPDATE "users" SET "roleId" = CASE "role"::text
    WHEN 'ADMIN' THEN 'role_admin'
    WHEN 'ACCOUNTANT' THEN 'role_accountant'
    WHEN 'CUSTOMER' THEN 'role_customer'
END;
ALTER TABLE "users" ALTER COLUMN "roleId" SET NOT NULL;
ALTER TABLE "users" DROP COLUMN "role";

-- DropEnum
DROP TYPE "UserRole";

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "journal_entries" ADD COLUMN "amendedFromId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "journal_entries_amendedFromId_key" ON "journal_entries"("amendedFromId");

-- AddForeignKey
ALTER TABLE "journal_entries" ADD CONSTRAINT "journal_entries_amendedFromId_fkey" FOREIGN KEY ("amendedFromId") REFERENCES "journal_entries"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "bills" ADD COLUMN "status" "BillStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "revisions" (
    "id" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB,
    "reason" TEXT NOT NULL,
    "userId" TEXT,
    "userName" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversalEntryId" TEXT,
    "newEntryId" TEXT,

    CONSTRAINT "revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "revisions_entity_entityId_idx" ON "revisions"("entity", "entityId");
