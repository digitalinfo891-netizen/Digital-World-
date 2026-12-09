-- AlterTable
ALTER TABLE "UsdtLedger" ADD COLUMN     "milestoneRewardId" TEXT;

-- CreateTable
CREATE TABLE "MilestoneReward" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "milestone" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "amount" DECIMAL(18,8) NOT NULL,
    "triggerPaymentId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MilestoneReward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LoanWalletRewardCredit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "milestoneRewardId" TEXT NOT NULL,
    "amount" DECIMAL(24,8) NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoanWalletRewardCredit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpgradeWallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "balance" DECIMAL(24,8) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UpgradeWallet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UpgradeWalletTransaction" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "walletId" TEXT NOT NULL,
    "milestoneRewardId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" DECIMAL(24,8) NOT NULL,
    "balanceBefore" DECIMAL(24,8) NOT NULL,
    "balanceAfter" DECIMAL(24,8) NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UpgradeWalletTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MilestoneReward_idempotencyKey_key" ON "MilestoneReward"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MilestoneReward_userId_createdAt_idx" ON "MilestoneReward"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MilestoneReward_triggerPaymentId_idx" ON "MilestoneReward"("triggerPaymentId");

-- CreateIndex
CREATE INDEX "MilestoneReward_milestone_component_idx" ON "MilestoneReward"("milestone", "component");

-- CreateIndex
CREATE UNIQUE INDEX "LoanWalletRewardCredit_milestoneRewardId_key" ON "LoanWalletRewardCredit"("milestoneRewardId");

-- CreateIndex
CREATE INDEX "LoanWalletRewardCredit_userId_createdAt_idx" ON "LoanWalletRewardCredit"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "LoanWalletRewardCredit_walletId_createdAt_idx" ON "LoanWalletRewardCredit"("walletId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UpgradeWallet_userId_key" ON "UpgradeWallet"("userId");

-- CreateIndex
CREATE INDEX "UpgradeWallet_userId_idx" ON "UpgradeWallet"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "UpgradeWalletTransaction_milestoneRewardId_key" ON "UpgradeWalletTransaction"("milestoneRewardId");

-- CreateIndex
CREATE INDEX "UpgradeWalletTransaction_userId_createdAt_idx" ON "UpgradeWalletTransaction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "UpgradeWalletTransaction_walletId_createdAt_idx" ON "UpgradeWalletTransaction"("walletId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UsdtLedger_milestoneRewardId_key" ON "UsdtLedger"("milestoneRewardId");

-- AddForeignKey
ALTER TABLE "UsdtLedger" ADD CONSTRAINT "UsdtLedger_milestoneRewardId_fkey" FOREIGN KEY ("milestoneRewardId") REFERENCES "MilestoneReward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MilestoneReward" ADD CONSTRAINT "MilestoneReward_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MilestoneReward" ADD CONSTRAINT "MilestoneReward_triggerPaymentId_fkey" FOREIGN KEY ("triggerPaymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanWalletRewardCredit" ADD CONSTRAINT "LoanWalletRewardCredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanWalletRewardCredit" ADD CONSTRAINT "LoanWalletRewardCredit_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "LoanWallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoanWalletRewardCredit" ADD CONSTRAINT "LoanWalletRewardCredit_milestoneRewardId_fkey" FOREIGN KEY ("milestoneRewardId") REFERENCES "MilestoneReward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpgradeWallet" ADD CONSTRAINT "UpgradeWallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpgradeWalletTransaction" ADD CONSTRAINT "UpgradeWalletTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpgradeWalletTransaction" ADD CONSTRAINT "UpgradeWalletTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "UpgradeWallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UpgradeWalletTransaction" ADD CONSTRAINT "UpgradeWalletTransaction_milestoneRewardId_fkey" FOREIGN KEY ("milestoneRewardId") REFERENCES "MilestoneReward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
