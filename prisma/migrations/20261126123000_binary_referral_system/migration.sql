-- CreateEnum
CREATE TYPE "BinaryPosition" AS ENUM ('LEFT', 'RIGHT');

-- CreateEnum
CREATE TYPE "BinaryTokenType" AS ENUM ('SMO', 'SST', 'SMM');

-- CreateTable
CREATE TABLE "BinaryPlacement" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "parentId" TEXT,
    "position" "BinaryPosition",
    "depth" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BinaryPlacement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BinaryTokenSimulation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "qualifyingAmount" DECIMAL(18,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "simulatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BinaryTokenSimulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BinaryTokenSimulationLine" (
    "id" TEXT NOT NULL,
    "simulationId" TEXT NOT NULL,
    "recipientUserId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "tokenType" "BinaryTokenType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BinaryTokenSimulationLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BinaryTokenRate" (
    "id" TEXT NOT NULL,
    "tokenType" "BinaryTokenType" NOT NULL,
    "rateInr" DECIMAL(18,4),
    "conversionEnabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "BinaryTokenRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BinaryTokenRateAudit" (
    "id" TEXT NOT NULL,
    "tokenType" "BinaryTokenType" NOT NULL,
    "oldRateInr" DECIMAL(18,4),
    "newRateInr" DECIMAL(18,4),
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BinaryTokenRateAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BinaryPlacement_userId_key" ON "BinaryPlacement"("userId");

-- CreateIndex
CREATE INDEX "BinaryPlacement_parentId_idx" ON "BinaryPlacement"("parentId");

-- CreateIndex
CREATE INDEX "BinaryPlacement_depth_idx" ON "BinaryPlacement"("depth");

-- CreateIndex
CREATE UNIQUE INDEX "BinaryPlacement_parentId_position_key" ON "BinaryPlacement"("parentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "BinaryTokenSimulation_paymentId_key" ON "BinaryTokenSimulation"("paymentId");

-- CreateIndex
CREATE INDEX "BinaryTokenSimulation_memberId_simulatedAt_idx" ON "BinaryTokenSimulation"("memberId", "simulatedAt");

-- CreateIndex
CREATE INDEX "BinaryTokenSimulationLine_recipientUserId_createdAt_idx" ON "BinaryTokenSimulationLine"("recipientUserId", "createdAt");

-- CreateIndex
CREATE INDEX "BinaryTokenSimulationLine_tokenType_level_idx" ON "BinaryTokenSimulationLine"("tokenType", "level");

-- CreateIndex
CREATE UNIQUE INDEX "BinaryTokenSimulationLine_simulationId_level_key" ON "BinaryTokenSimulationLine"("simulationId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "BinaryTokenRate_tokenType_key" ON "BinaryTokenRate"("tokenType");

-- CreateIndex
CREATE INDEX "BinaryTokenRateAudit_tokenType_effectiveAt_idx" ON "BinaryTokenRateAudit"("tokenType", "effectiveAt");

-- CreateIndex
CREATE INDEX "BinaryTokenRateAudit_actorId_createdAt_idx" ON "BinaryTokenRateAudit"("actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "BinaryPlacement" ADD CONSTRAINT "BinaryPlacement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryPlacement" ADD CONSTRAINT "BinaryPlacement_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "BinaryPlacement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenSimulation" ADD CONSTRAINT "BinaryTokenSimulation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenSimulation" ADD CONSTRAINT "BinaryTokenSimulation_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenSimulationLine" ADD CONSTRAINT "BinaryTokenSimulationLine_simulationId_fkey" FOREIGN KEY ("simulationId") REFERENCES "BinaryTokenSimulation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenSimulationLine" ADD CONSTRAINT "BinaryTokenSimulationLine_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenRate" ADD CONSTRAINT "BinaryTokenRate_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BinaryTokenRateAudit" ADD CONSTRAINT "BinaryTokenRateAudit_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Binary placement integrity
ALTER TABLE "BinaryPlacement"
ADD CONSTRAINT "BinaryPlacement_root_child_check"
CHECK (
    (
        "parentId" IS NULL
        AND "position" IS NULL
        AND "depth" = 0
    )
    OR
    (
        "parentId" IS NOT NULL
        AND "position" IS NOT NULL
        AND "depth" > 0
    )
);

ALTER TABLE "BinaryPlacement"
ADD CONSTRAINT "BinaryPlacement_no_self_parent_check"
CHECK ("parentId" IS NULL OR "parentId" <> "id");

-- Binary simulation level and token integrity
ALTER TABLE "BinaryTokenSimulationLine"
ADD CONSTRAINT "BinaryTokenSimulationLine_level_token_check"
CHECK (
    ("level" BETWEEN 1 AND 9 AND "tokenType" = 'SMO')
    OR ("level" = 10 AND "tokenType" = 'SST')
    OR ("level" = 11 AND "tokenType" = 'SMM')
);

-- Only qualifying INR 190 membership payments can be simulated
ALTER TABLE "BinaryTokenSimulation"
ADD CONSTRAINT "BinaryTokenSimulation_qualifying_payment_check"
CHECK (
    "qualifyingAmount" = 190.00
    AND "currency" = 'INR'
);
