CREATE TYPE "SchoolRequestStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED'
);

CREATE TABLE "SchoolRequest" (
    "id" TEXT NOT NULL,
    "pinCode" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "schoolAddress" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "requestNote" TEXT,
    "status" "SchoolRequestStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "requestedById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SchoolRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "School" (
    "id" TEXT NOT NULL,
    "pinCode" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "schoolAddress" TEXT,
    "contactName" TEXT,
    "contactPhone" TEXT,
    "contactEmail" TEXT,
    "approvedFromRequestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "School_pinCode_key"
    ON "School"("pinCode");

CREATE UNIQUE INDEX "School_approvedFromRequestId_key"
    ON "School"("approvedFromRequestId");

CREATE UNIQUE INDEX "SchoolRequest_pending_pinCode_key"
    ON "SchoolRequest"("pinCode")
    WHERE "status" = 'PENDING';

CREATE INDEX "SchoolRequest_pinCode_createdAt_idx"
    ON "SchoolRequest"("pinCode", "createdAt");

CREATE INDEX "SchoolRequest_status_createdAt_idx"
    ON "SchoolRequest"("status", "createdAt");

CREATE INDEX "SchoolRequest_requestedById_createdAt_idx"
    ON "SchoolRequest"("requestedById", "createdAt");

ALTER TABLE "SchoolRequest"
    ADD CONSTRAINT "SchoolRequest_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SchoolRequest"
    ADD CONSTRAINT "SchoolRequest_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "School"
    ADD CONSTRAINT "School_approvedFromRequestId_fkey"
    FOREIGN KEY ("approvedFromRequestId") REFERENCES "SchoolRequest"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;