ALTER TABLE "User"
  ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "demoBatchId" TEXT,
  ADD COLUMN "demoCreatedAt" TIMESTAMP(3),
  ADD COLUMN "demoConvertedAt" TIMESTAMP(3),
  ADD COLUMN "demoConvertedById" TEXT;

CREATE INDEX "User_isDemo_demoBatchId_idx"
  ON "User"("isDemo", "demoBatchId");
