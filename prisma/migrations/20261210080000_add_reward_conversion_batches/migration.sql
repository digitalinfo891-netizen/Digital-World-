CREATE TYPE "RewardConversionCategory" AS ENUM ('LEGACY', 'BASE', 'PAID_BONUS');

ALTER TABLE "RewardConversion" ADD COLUMN "batchId" TEXT, ADD COLUMN "category" "RewardConversionCategory";

CREATE TABLE "RewardConversionBatch" ("id" TEXT NOT NULL, "createdById" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'COMPLETED', "totalPoints" INTEGER NOT NULL, "totalUsdt" DECIMAL(18,8) NOT NULL, "accountCount" INTEGER NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "RewardConversionBatch_pkey" PRIMARY KEY ("id"));

CREATE INDEX "RewardConversionBatch_createdById_createdAt_idx" ON "RewardConversionBatch"("createdById", "createdAt");
CREATE INDEX "RewardConversionBatch_status_createdAt_idx" ON "RewardConversionBatch"("status", "createdAt");
CREATE INDEX "RewardConversion_batchId_idx" ON "RewardConversion"("batchId");
CREATE UNIQUE INDEX "RewardConversion_batchId_userId_category_key" ON "RewardConversion"("batchId", "userId", "category");

ALTER TABLE "RewardConversion" ADD CONSTRAINT "RewardConversion_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "RewardConversionBatch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RewardConversionBatch" ADD CONSTRAINT "RewardConversionBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
