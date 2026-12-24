BEGIN;

CREATE TYPE "EntitlementSource" AS ENUM ('PAYMENT', 'ADMIN');

ALTER TABLE "Entitlement" ALTER COLUMN "paymentId" DROP NOT NULL;

ALTER TABLE "Entitlement" ADD COLUMN "source" "EntitlementSource" NOT NULL DEFAULT 'PAYMENT', ADD COLUMN "grantedById" TEXT;


ALTER TABLE "Entitlement" ADD CONSTRAINT "Entitlement_grantedById_fkey" FOREIGN KEY ("grantedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
