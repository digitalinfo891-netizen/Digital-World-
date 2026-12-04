-- CreateEnum
CREATE TYPE "TourApplicationStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED', 'COMPLETED');

-- CreateTable
CREATE TABLE "TourPackage" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "destination" TEXT NOT NULL,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "capacity" INTEGER,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TourPackage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TourApplication" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tourPackageId" TEXT NOT NULL,
    "status" "TourApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "memberNote" TEXT,
    "adminNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TourApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TourPackage_isPublished_startDate_idx" ON "TourPackage"("isPublished", "startDate");

-- CreateIndex
CREATE INDEX "TourApplication_userId_status_idx" ON "TourApplication"("userId", "status");

-- CreateIndex
CREATE INDEX "TourApplication_tourPackageId_status_idx" ON "TourApplication"("tourPackageId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TourApplication_userId_tourPackageId_key" ON "TourApplication"("userId", "tourPackageId");

-- AddForeignKey
ALTER TABLE "TourApplication" ADD CONSTRAINT "TourApplication_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TourApplication" ADD CONSTRAINT "TourApplication_tourPackageId_fkey" FOREIGN KEY ("tourPackageId") REFERENCES "TourPackage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
