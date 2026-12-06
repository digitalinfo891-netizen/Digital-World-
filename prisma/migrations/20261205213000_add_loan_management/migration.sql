-- CreateEnum
CREATE TYPE "LoanAsset" AS ENUM ('INR', 'USDT', 'SMO', 'SST', 'SMM');


-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'CLOSED', 'CANCELLED');


-- CreateEnum
CREATE TYPE "LoanTransactionType" AS ENUM ('ALLOTMENT_CREDIT', 'INTERNAL_REPAYMENT', 'EXTERNAL_REPAYMENT', 'EXTERNAL_DISBURSEMENT', 'ADMIN_ADJUSTMENT');


-- CreateEnum
CREATE TYPE "LoanRepaymentMethod" AS ENUM ('QR', 'UPI', 'USDT');


-- CreateEnum
CREATE TYPE "LoanRepaymentStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED');


-- CreateEnum
CREATE TYPE "LoanDisbursementStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'REJECTED', 'CANCELLED');


-- CreateTable
CREATE TABLE "Loan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "asset" "LoanAsset" NOT NULL,
    "principal" DECIMAL(24,8) NOT NULL,
    "outstanding" DECIMAL(24,8) NOT NULL,
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Loan_pkey" PRIMARY KEY ("id")
);


-- CreateTable
CREATE TABLE "LoanWallet" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "asset" "LoanAsset" NOT NULL,
    "balance" DECIMAL(24,8) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanWallet_pkey" PRIMARY KEY ("id")
);


-- CreateTable
CREATE TABLE "LoanTransaction" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "walletId" TEXT,
    "userId" TEXT NOT NULL,
    "actorId" TEXT,
    "type" "LoanTransactionType" NOT NULL,
    "amount" DECIMAL(24,8) NOT NULL,
    "walletBalanceBefore" DECIMAL(24,8),
    "walletBalanceAfter" DECIMAL(24,8),
    "outstandingBefore" DECIMAL(24,8) NOT NULL,
    "outstandingAfter" DECIMAL(24,8) NOT NULL,
    "repaymentId" TEXT,
    "disbursementId" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoanTransaction_pkey" PRIMARY KEY ("id")
);


-- CreateTable
CREATE TABLE "LoanRepayment" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reviewedById" TEXT,
    "method" "LoanRepaymentMethod" NOT NULL,
    "status" "LoanRepaymentStatus" NOT NULL DEFAULT 'PENDING',
    "paymentAmount" DECIMAL(24,8) NOT NULL,
    "paymentCurrency" TEXT NOT NULL,
    "loanAmount" DECIMAL(24,8) NOT NULL,
    "usdtInrRateSnapshot" DECIMAL(18,4),
    "assetInrRateSnapshot" DECIMAL(18,8),
    "network" TEXT,
    "transactionRef" TEXT,
    "destinationSnapshot" JSONB,
    "proofUrl" TEXT,
    "payerReference" TEXT,
    "adminNote" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanRepayment_pkey" PRIMARY KEY ("id")
);


-- CreateTable
CREATE TABLE "LoanDisbursement" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "processedById" TEXT,
    "asset" "LoanAsset" NOT NULL,
    "amount" DECIMAL(24,8) NOT NULL,
    "destinationType" TEXT NOT NULL,
    "destinationSnapshot" JSONB NOT NULL,
    "transactionRef" TEXT,
    "status" "LoanDisbursementStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LoanDisbursement_pkey" PRIMARY KEY ("id")
);


-- CreateIndex
CREATE INDEX "Loan_userId_status_createdAt_idx" ON "Loan"("userId", "status", "createdAt");


-- CreateIndex
CREATE INDEX "Loan_asset_status_idx" ON "Loan"("asset", "status");


-- CreateIndex
CREATE INDEX "LoanWallet_userId_idx" ON "LoanWallet"("userId");


-- CreateIndex
CREATE UNIQUE INDEX "LoanWallet_userId_asset_key" ON "LoanWallet"("userId", "asset");


-- CreateIndex
CREATE UNIQUE INDEX "LoanTransaction_repaymentId_key" ON "LoanTransaction"("repaymentId");


-- CreateIndex
CREATE UNIQUE INDEX "LoanTransaction_disbursementId_key" ON "LoanTransaction"("disbursementId");


-- CreateIndex
CREATE INDEX "LoanTransaction_loanId_createdAt_idx" ON "LoanTransaction"("loanId", "createdAt");


-- CreateIndex
CREATE INDEX "LoanTransaction_userId_createdAt_idx" ON "LoanTransaction"("userId", "createdAt");


-- CreateIndex
CREATE INDEX "LoanTransaction_type_createdAt_idx" ON "LoanTransaction"("type", "createdAt");


-- CreateIndex
CREATE UNIQUE INDEX "LoanRepayment_transactionRef_key" ON "LoanRepayment"("transactionRef");


-- CreateIndex
CREATE INDEX "LoanRepayment_loanId_status_createdAt_idx" ON "LoanRepayment"("loanId", "status", "createdAt");


-- CreateIndex
CREATE INDEX "LoanRepayment_userId_createdAt_idx" ON "LoanRepayment"("userId", "createdAt");


-- CreateIndex
CREATE UNIQUE INDEX "LoanDisbursement_transactionRef_key" ON "LoanDisbursement"("transactionRef");


-- CreateIndex
CREATE INDEX "LoanDisbursement_loanId_status_createdAt_idx" ON "LoanDisbursement"("loanId", "status", "createdAt");


-- CreateIndex
CREATE INDEX "LoanDisbursement_userId_createdAt_idx" ON "LoanDisbursement"("userId", "createdAt");


-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "Loan" ADD CONSTRAINT "Loan_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanWallet" ADD CONSTRAINT "LoanWallet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "LoanWallet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_repaymentId_fkey" FOREIGN KEY ("repaymentId") REFERENCES "LoanRepayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanTransaction" ADD CONSTRAINT "LoanTransaction_disbursementId_fkey" FOREIGN KEY ("disbursementId") REFERENCES "LoanDisbursement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanRepayment" ADD CONSTRAINT "LoanRepayment_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanDisbursement" ADD CONSTRAINT "LoanDisbursement_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanDisbursement" ADD CONSTRAINT "LoanDisbursement_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- AddForeignKey
ALTER TABLE "LoanDisbursement" ADD CONSTRAINT "LoanDisbursement_processedById_fkey" FOREIGN KEY ("processedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
