-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'UPI';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "destinationSnapshot" JSONB;
