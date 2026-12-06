CREATE TYPE "AuthOtpPurpose" AS ENUM ('REGISTER', 'FORGOT_USERNAME', 'RESET_PASSWORD');
CREATE TABLE "AuthOtpChallenge" ("id" TEXT NOT NULL, "phoneE164" TEXT NOT NULL, "purpose" "AuthOtpPurpose" NOT NULL, "providerRequestId" TEXT, "expiresAt" TIMESTAMP(3) NOT NULL, "verifiedAt" TIMESTAMP(3), "consumedAt" TIMESTAMP(3), "attempts" INTEGER NOT NULL DEFAULT 0, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "AuthOtpChallenge_pkey" PRIMARY KEY ("id"));
CREATE TABLE "AuthRecoveryToken" ("id" TEXT NOT NULL, "userId" TEXT NOT NULL, "tokenHash" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL, "usedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "AuthRecoveryToken_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "AuthOtpChallenge_providerRequestId_key" ON "AuthOtpChallenge"("providerRequestId");
CREATE INDEX "AuthOtpChallenge_phoneE164_purpose_createdAt_idx" ON "AuthOtpChallenge"("phoneE164", "purpose", "createdAt");
CREATE INDEX "AuthOtpChallenge_expiresAt_idx" ON "AuthOtpChallenge"("expiresAt");
CREATE UNIQUE INDEX "AuthRecoveryToken_tokenHash_key" ON "AuthRecoveryToken"("tokenHash");
CREATE INDEX "AuthRecoveryToken_userId_expiresAt_idx" ON "AuthRecoveryToken"("userId", "expiresAt");
ALTER TABLE "AuthRecoveryToken" ADD CONSTRAINT "AuthRecoveryToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
