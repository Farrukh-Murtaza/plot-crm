-- CreateEnum
CREATE TYPE "EnquiryInterest" AS ENUM ('BUY_PLOT', 'SITE_VISIT');

-- CreateEnum
CREATE TYPE "ContactVia" AS ENUM ('PHONE', 'WHATSAPP');

-- CreateEnum
CREATE TYPE "EnquiryStatus" AS ENUM ('NEW', 'CONTACTED', 'CLOSED');

-- AlterTable
ALTER TABLE "settings" ADD COLUMN     "companyAddressUr" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "companyWhatsapp" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "officeHours" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "officeHoursUr" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "amenities" (
    "id" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameUr" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT 'check',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "amenities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enquiries" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "interest" "EnquiryInterest" NOT NULL,
    "contactVia" "ContactVia" NOT NULL,
    "message" TEXT,
    "propertyId" TEXT,
    "status" "EnquiryStatus" NOT NULL DEFAULT 'NEW',
    "staffNote" TEXT,
    "handledById" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "amenities_sortOrder_idx" ON "amenities"("sortOrder");

-- CreateIndex
CREATE INDEX "enquiries_status_createdAt_idx" ON "enquiries"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enquiries" ADD CONSTRAINT "enquiries_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Amenities from the Phase 1 brochure, so the website has them from the start (staff can edit them).
INSERT INTO "amenities" ("id","nameEn","nameUr","icon","sortOrder","updatedAt") VALUES
('amenity_carpet_roads','Carpeted roads','کارپٹ روڈ','route',1,NOW()),
('amenity_security','24-hour security','24 گھنٹے سیکیورٹی','shield-check',2,NOW()),
('amenity_parks','Parks','پارک','trees',3,NOW()),
('amenity_cctv','CCTV cameras','سی سی ٹی وی کیمرہ','cctv',4,NOW()),
('amenity_mosque','Mosque','مسجد','moon-star',5,NOW()),
('amenity_school','School','سکول','school',6,NOW()),
('amenity_market','Commercial market','کمرشل مارکیٹ','store',7,NOW()),
('amenity_water','Water filtration plant','واٹر فلٹریشن پلانٹ','droplets',8,NOW()),
('amenity_lights','Street lights','سٹریٹ لائٹس','lightbulb',9,NOW()),
('amenity_community','Community centre','کمیونٹی سنٹر','users',10,NOW()),
('amenity_gate','Colony gate','کالونی گیٹ','door-open',11,NOW()),
('amenity_sewerage','Sewerage','سیوریج','waves',12,NOW()),
('amenity_wall','Boundary wall','چار دیواری','brick-wall',13,NOW()),
('amenity_green_belt','Green belt','گرین بیلٹ','sprout',14,NOW());
