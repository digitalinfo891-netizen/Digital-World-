-- CreateEnum
CREATE TYPE "SupportRequestTopic" AS ENUM (
    'ACCOUNT_LOGIN',
    'CREDIT_ACTIVATION',
    'WALLET_PAYMENT_REWARDS',
    'COURSE_LEARNING',
    'SCHOOL_INSTITUTE',
    'OTHER'
);

-- CreateEnum
CREATE TYPE "SupportRequestStatus" AS ENUM (
    'PENDING',
    'IN_PROGRESS',
    'RESOLVED',
    'REJECTED'
);

-- CreateTable
CREATE TABLE "SupportRequest" (
    "id" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "username" TEXT,
    "topic" "SupportRequestTopic" NOT NULL,
    "message" TEXT NOT NULL,
    "status" "SupportRequestStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SupportRequest_status_createdAt_idx"
ON "SupportRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SupportRequest_topic_createdAt_idx"
ON "SupportRequest"("topic", "createdAt");

-- CreateIndex
CREATE INDEX "SupportRequest_mobile_createdAt_idx"
ON "SupportRequest"("mobile", "createdAt");