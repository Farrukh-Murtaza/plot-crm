-- Payment instructions printed on monthly dues bills.
ALTER TABLE "settings" ADD COLUMN "billNote" TEXT NOT NULL DEFAULT '';
