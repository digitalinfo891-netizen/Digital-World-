
import { connection, NextResponse } from "next/server";
import {
  EntitlementSource,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ROOT_USER_ID = "cmvg4l4o50000llokf68mavnx";
const ACTIVATION_FEE_INR = 200;
const MAX_NETWORK_LEVEL = 111;

export async function POST(request: Request) {
  await connection();

  try {
    const admin = await getCurrentUser();

    if (!admin || admin.role !== UserRole.SUPER_ADMIN || admin.isDemo) {
      return NextResponse.json(
        {
          success: false,
          error: "Only a non-demo Super Admin can activate Credit Activation.",
        },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null);
    const userId =
      typeof body?.userId === "string" ? body.userId.trim() : "";

    if (!userId) {
      return NextResponse.json(
        { success: false, error: "A valid user ID is required." },
        { status: 400 },
      );
    }

    const result = await prisma.$transaction(
      async (tx) => {
        // Lock the member to prevent concurrent activation requests.
        const lockedUsers = await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "User"
          WHERE "id" = ${userId}
          FOR UPDATE
        `;

        if (lockedUsers.length === 0) {
          throw new Error("USER_NOT_FOUND");
        }

        const member = await tx.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            role: true,
            isDemo: true,
          },
        });

        if (!member || member.role !== UserRole.LEARNER) {
          throw new Error("MEMBER_NOT_ELIGIBLE");
        }

        const root = await tx.user.findUnique({
          where: { id: ROOT_USER_ID },
          select: {
            id: true,
            role: true,
            isDemo: true,
          },
        });

        if (
          !root ||
          root.role !== UserRole.SUPER_ADMIN ||
          root.isDemo
        ) {
          throw new Error("ROOT_VALIDATION_FAILED");
        }

        // Verify that the member belongs to the configured root's
        // binary downline within levels 1 through 111.
        const downlineRows = await tx.$queryRaw<
          Array<{ eligible: boolean }>
        >`
          WITH RECURSIVE downline AS (
            SELECT
              child.id AS placement_id,
              child."userId" AS "userId",
              1::int AS network_level,
              ARRAY[child.id]::text[] AS visited
            FROM "BinaryPlacement" root_placement
            JOIN "BinaryPlacement" child
              ON child."parentId" = root_placement.id
            WHERE root_placement."userId" = ${ROOT_USER_ID}

            UNION ALL

            SELECT
              child.id AS placement_id,
              child."userId" AS "userId",
              parent.network_level + 1 AS network_level,
              parent.visited || child.id AS visited
            FROM "BinaryPlacement" child
            JOIN downline parent
              ON child."parentId" = parent.placement_id
            WHERE parent.network_level < ${MAX_NETWORK_LEVEL}
              AND NOT (child.id = ANY(parent.visited))
          )
          SELECT EXISTS (
            SELECT 1
            FROM downline
            WHERE downline."userId" = ${userId}
              AND downline.network_level <= ${MAX_NETWORK_LEVEL}
          ) AS eligible
        `;

        if (!downlineRows[0]?.eligible) {
          throw new Error("MEMBER_NOT_IN_ELIGIBLE_DOWNLINE");
        }

        const existingActivation =
          await tx.creditActivation.findUnique({
            where: { userId },
            select: {
              id: true,
              activatedAt: true,
            },
          });

        const existingEntitlement =
          await tx.entitlement.findUnique({
            where: { userId },
            select: {
              id: true,
              paymentId: true,
              source: true,
              grantedById: true,
              revokedAt: true,
            },
          });

        // Entitlement is unique per user. Never overwrite or silently
        // replace a revoked entitlement.
        if (existingEntitlement?.revokedAt) {
          throw new Error("REVOKED_ENTITLEMENT_REVIEW");
        }

        // Validate the provenance of any existing active entitlement.
        let hasValidLifetimeAccess = false;

        if (existingEntitlement) {
          if (
            existingEntitlement.source === EntitlementSource.ADMIN &&
            existingEntitlement.grantedById
          ) {
            hasValidLifetimeAccess = true;
          } else if (
            existingEntitlement.source === EntitlementSource.PAYMENT &&
            existingEntitlement.paymentId
          ) {
            const payment = await tx.payment.findFirst({
              where: {
                id: existingEntitlement.paymentId,
                userId,
                status: PaymentStatus.CONFIRMED,
                purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
              },
              select: { id: true },
            });

            if (!payment) {
              throw new Error("INVALID_ENTITLEMENT_REVIEW");
            }

            hasValidLifetimeAccess = true;
          } else {
            throw new Error("INVALID_ENTITLEMENT_REVIEW");
          }
        }

        // A confirmed lifetime payment without a corresponding valid
        // entitlement requires manual review.
        if (!existingEntitlement) {
          const confirmedMembershipPayment =
            await tx.payment.findFirst({
              where: {
                userId,
                status: PaymentStatus.CONFIRMED,
                purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
              },
              select: { id: true },
            });

          if (confirmedMembershipPayment) {
            throw new Error("INVALID_ENTITLEMENT_REVIEW");
          }
        }

        // Existing activation: never debit again.
        if (existingActivation) {
          let entitlementGranted = false;
          let entitlementId = existingEntitlement?.id ?? null;

          if (!existingEntitlement) {
            const entitlement = await tx.entitlement.create({
              data: {
                userId,
                paymentId: null,
                source: EntitlementSource.ADMIN,
                grantedById: admin.id,
                reason:
                  "Lifetime access granted with existing Credit Activation.",
              },
              select: { id: true },
            });

            entitlementId = entitlement.id;
            entitlementGranted = true;

            await tx.auditLog.create({
              data: {
                actorId: admin.id,
                action: "ADMIN_LIFETIME_ENTITLEMENT_GRANTED",
                entityType: "Entitlement",
                entityId: entitlement.id,
                metadata: {
                  userId,
                  activationId: existingActivation.id,
                  reason: "EXISTING_CREDIT_ACTIVATION",
                  debitAmountInr: 0,
                },
              },
            });
          }

          let demoConverted = false;

          if (member.isDemo) {
            await tx.user.update({
              where: { id: userId },
              data: { isDemo: false },
            });

            demoConverted = true;

            await tx.auditLog.create({
              data: {
                actorId: admin.id,
                action: "DEMO_USER_CONVERTED_TO_GENUINE",
                entityType: "User",
                entityId: userId,
                metadata: {
                  userId,
                  reason: "EXISTING_CREDIT_ACTIVATION",
                  activationId: existingActivation.id,
                },
              },
            });
          }

          return {
            operation: "EXISTING_ACTIVATION",
            activationId: existingActivation.id,
            entitlementId,
            entitlementGranted,
            lifetimeAccessAlreadyExisted: hasValidLifetimeAccess,
            userId,
            feeAmountInr: 0,
            balanceBefore: null,
            balanceAfter: null,
            demoConverted,
            activatedAt: existingActivation.activatedAt,
          };
        }

        // Existing active lifetime access is preserved. The member
        // still needs Credit Activation, so the activation fee applies.
        const wallet = await tx.creditWallet.upsert({
          where: { userId },
          create: {
            userId,
            balance: new Prisma.Decimal(0),
          },
          update: {},
          select: { id: true },
        });

        // Lock and re-read the wallet balance.
        await tx.$queryRaw`
          SELECT "id"
          FROM "CreditWallet"
          WHERE "id" = ${wallet.id}
          FOR UPDATE
        `;

        const currentWallet =
          await tx.creditWallet.findUniqueOrThrow({
            where: { id: wallet.id },
            select: { balance: true },
          });

        const fee = new Prisma.Decimal(ACTIVATION_FEE_INR);
        const before = currentWallet.balance;
        const after = before.minus(fee);

        // No insufficient-balance restriction. Negative balances
        // are explicitly allowed by the current business policy.
        const activation = await tx.creditActivation.create({
          data: {
            userId,
            activatedById: admin.id,
            feeAmount: fee,
            currency: "INR",
          },
          select: {
            id: true,
            userId: true,
            activatedAt: true,
          },
        });

        const transaction = await tx.creditTransaction.create({
          data: {
            userId,
            walletId: wallet.id,
            activationId: activation.id,
            type: "ADMIN_DEBIT",
            amount: fee.negated(),
            balanceBefore: before,
            balanceAfter: after,
            description:
              "Credit Activation membership fee - individual activation",
          },
          select: {
            id: true,
            type: true,
            amount: true,
            balanceBefore: true,
            balanceAfter: true,
            createdAt: true,
          },
        });

        await tx.creditWallet.update({
          where: { id: wallet.id },
          data: { balance: after },
        });

        let entitlementId = existingEntitlement?.id ?? null;
        let entitlementGranted = false;

        // Create an ADMIN lifetime entitlement only if none exists.
        if (!existingEntitlement) {
          const entitlement = await tx.entitlement.create({
            data: {
              userId,
              paymentId: null,
              source: EntitlementSource.ADMIN,
              grantedById: admin.id,
              reason:
                "Lifetime access granted with Credit Activation.",
            },
            select: { id: true },
          });

          entitlementId = entitlement.id;
          entitlementGranted = true;

          await tx.auditLog.create({
            data: {
              actorId: admin.id,
              action: "ADMIN_LIFETIME_ENTITLEMENT_GRANTED",
              entityType: "Entitlement",
              entityId: entitlement.id,
              metadata: {
                userId,
                activationId: activation.id,
                reason: "NEW_CREDIT_ACTIVATION",
                debitAmountInr: ACTIVATION_FEE_INR,
              },
            },
          });
        }

        let demoConverted = false;

        if (member.isDemo) {
          await tx.user.update({
            where: { id: userId },
            data: { isDemo: false },
          });

          demoConverted = true;

          await tx.auditLog.create({
            data: {
              actorId: admin.id,
              action: "DEMO_USER_CONVERTED_TO_GENUINE",
              entityType: "User",
              entityId: userId,
              metadata: {
                userId,
                reason: "NEW_CREDIT_ACTIVATION",
                activationId: activation.id,
              },
            },
          });
        }

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "CREDIT_ACTIVATION_CREATED",
            entityType: "CreditActivation",
            entityId: activation.id,
            metadata: {
              userId,
              transactionId: transaction.id,
              entitlementId,
              amountInr: ACTIVATION_FEE_INR,
              balanceBefore: before.toString(),
              balanceAfter: after.toString(),
              activationType: "INDIVIDUAL",
              demoConverted,
            },
          },
        });

        return {
          operation: "NEW_ACTIVATION",
          activationId: activation.id,
          transactionId: transaction.id,
          entitlementId,
          entitlementGranted,
          lifetimeAccessAlreadyExisted: hasValidLifetimeAccess,
          userId,
          feeAmountInr: ACTIVATION_FEE_INR,
          balanceBefore: before.toString(),
          balanceAfter: after.toString(),
          demoConverted,
          activatedAt: activation.activatedAt,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 30000,
        timeout: 30000,
      },
    );

    return NextResponse.json(
      {
        success: true,
        message:
          result.operation === "EXISTING_ACTIVATION"
            ? "Existing Credit Activation verified. Lifetime access and user status updated where necessary. No additional fee deducted."
            : "Credit Activation and lifetime access completed successfully.",
        ...result,
        rewardsNote:
          "Credit Activation does not trigger referral or milestone rewards.",
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Individual Credit Activation failed:", error);

    const message = error instanceof Error ? error.message : "";

    const errors: Record<
      string,
      { status: number; message: string }
    > = {
      USER_NOT_FOUND: {
        status: 404,
        message: "User not found.",
      },
      MEMBER_NOT_ELIGIBLE: {
        status: 409,
        message: "Only Learner members can be activated.",
      },
      ROOT_VALIDATION_FAILED: {
        status: 409,
        message: "The configured root administrator failed validation.",
      },
      MEMBER_NOT_IN_ELIGIBLE_DOWNLINE: {
        status: 409,
        message:
          "This member is not in the configured root user's level 1–111 downline.",
      },
      REVOKED_ENTITLEMENT_REVIEW: {
        status: 409,
        message:
          "This member has a revoked entitlement. Manual review is required before proceeding.",
      },
      INVALID_ENTITLEMENT_REVIEW: {
        status: 409,
        message:
          "Lifetime payment or entitlement records have invalid or incomplete provenance. Manual review is required.",
      },
    };

    const knownError = errors[message];

    if (knownError) {
      return NextResponse.json(
        {
          success: false,
          error: knownError.message,
          code: message,
        },
        { status: knownError.status },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2002" ||
        error.code === "P2034" ||
        error.code === "P2028")
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "A concurrent database change prevented activation. Refresh the member data and try again.",
          code: error.code,
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error:
          "Individual Credit Activation failed. The transaction was rolled back.",
      },
      { status: 500 },
    );
  }
}
