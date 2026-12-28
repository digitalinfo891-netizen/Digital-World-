
import { connection, NextResponse } from "next/server";
import {
  PaymentPurpose,
  PaymentStatus,
  UserRole,
} from "@prisma/client";
import { createHmac } from "node:crypto";
import {
  classifyCreditActivationBatchMember,
  createCreditActivationBatchSnapshotHash,
  CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL,
  CREDIT_ACTIVATION_BATCH_FEE_INR,
  CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
  type CreditActivationBatchClassification,
  type CreditActivationBatchMemberState,
} from "@/lib/admin/credit-activation-batch";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type NetworkRow = {
  userId: string;
  name: string;
  username: string | null;
  role: string;
  isDemo: boolean;
  networkLevel: number;
};

type PreviewMember = CreditActivationBatchMemberState & {
  classification: CreditActivationBatchClassification;
  proposedDebitInr: number;
  proposedDemoConversion: boolean;
};

const CLASSIFICATIONS: CreditActivationBatchClassification[] = [
  "ALREADY_HAS_LIFETIME_ACCESS",
  "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT",
  "NEW_CREDIT_ACTIVATION_ELIGIBLE",
  "PAYMENT_BACKED_ACTIVATION_REPAIR",
  "PENDING_PAYMENT_PROTECTED",
  "REVOKED_ENTITLEMENT_REVIEW",
  "INVALID_ENTITLEMENT_REVIEW",
];

function signingSecret(): string {
  const value = process.env.AUTH_SECRET;

  if (!value || value.length < 32) {
    throw new Error(
      "AUTH_SECRET must be configured with at least 32 characters.",
    );
  }

  return value;
}

function signPreview(
  adminId: string,
  snapshotHash: string,
  maximumLevel: number,
  expiresAt: number,
): string {
  const signature = createHmac("sha256", signingSecret())
    .update(
      `${adminId}.${snapshotHash}.${maximumLevel}.${expiresAt}`,
    )
    .digest("hex");

  return Buffer.from(
    JSON.stringify({
      adminId,
      snapshotHash,
      maximumLevel,
      expiresAt,
      signature,
    }),
  ).toString("base64url");
}

async function readPreviewSnapshot(): Promise<{
  members: PreviewMember[];
  snapshotHash: string;
  networkCount: number;
}> {
  const maximumLevel = CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL;

  const networkRows = await prisma.$queryRaw<NetworkRow[]>`
    WITH RECURSIVE downline AS (
      SELECT
        child.id AS placement_id,
        child."userId" AS "userId",
        1::int AS "networkLevel",
        ARRAY[child.id]::text[] AS visited
      FROM "BinaryPlacement" root_placement
      JOIN "BinaryPlacement" child
        ON child."parentId" = root_placement.id
      WHERE root_placement."userId" =
        ${CREDIT_ACTIVATION_BATCH_ROOT_USER_ID}

      UNION ALL

      SELECT
        child.id AS placement_id,
        child."userId" AS "userId",
        parent."networkLevel" + 1 AS "networkLevel",
        parent.visited || child.id AS visited
      FROM "BinaryPlacement" child
      JOIN downline parent
        ON child."parentId" = parent.placement_id
      WHERE parent."networkLevel" < ${maximumLevel}
        AND NOT (child.id = ANY(parent.visited))
    )
    SELECT
      member.id AS "userId",
      member.name,
      member.username,
      member.role::text AS role,
      member."isDemo",
      downline."networkLevel"
    FROM downline
    JOIN "User" member
      ON member.id = downline."userId"
    ORDER BY downline."networkLevel", member.id
  `;

  const learners = networkRows.filter(
    (row) => row.role === "LEARNER",
  );

  const userIds = learners.map((row) => row.userId);

  if (userIds.length === 0) {
    return {
      members: [],
      snapshotHash: createCreditActivationBatchSnapshotHash(
        [],
        maximumLevel,
      ),
      networkCount: networkRows.length,
    };
  }

  const [
    activations,
    entitlements,
    payments,
    wallets,
  ] = await Promise.all([
    prisma.creditActivation.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true },
    }),

    prisma.entitlement.findMany({
      where: { userId: { in: userIds } },
      select: {
        id: true,
        userId: true,
        paymentId: true,
        source: true,
        grantedById: true,
        revokedAt: true,
      },
    }),

    prisma.payment.findMany({
      where: {
        userId: { in: userIds },
        purpose: PaymentPurpose.LIFETIME_MEMBERSHIP,
      },
      select: {
        id: true,
        userId: true,
        status: true,
      },
    }),

    prisma.creditWallet.findMany({
      where: { userId: { in: userIds } },
      select: {
        userId: true,
        balance: true,
      },
    }),
  ]);

  const activationSet = new Set(
    activations.map((item) => item.userId),
  );

  const entitlementByUser = new Map(
    entitlements.map((item) => [item.userId, item]),
  );

  const walletByUser = new Map(
    wallets.map((item) => [item.userId, item]),
  );

  const confirmedByUser = new Map<string, Set<string>>();
  const pendingUsers = new Set<string>();

  for (const payment of payments) {
    if (payment.status === PaymentStatus.CONFIRMED) {
      const ids =
        confirmedByUser.get(payment.userId) ?? new Set<string>();

      ids.add(payment.id);
      confirmedByUser.set(payment.userId, ids);
    } else if (
      payment.status === PaymentStatus.PENDING ||
      payment.status === PaymentStatus.UNDER_REVIEW
    ) {
      pendingUsers.add(payment.userId);
    }
  }

  const members: PreviewMember[] = learners.map((row) => {
    const entitlement =
      entitlementByUser.get(row.userId) ?? null;

    const confirmedIds =
      confirmedByUser.get(row.userId) ?? new Set<string>();

    const state: CreditActivationBatchMemberState = {
      userId: row.userId,
      name: row.name,
      username: row.username,
      role: row.role,
      networkLevel: Number(row.networkLevel),
      isDemo: row.isDemo,
      hasCreditActivation: activationSet.has(row.userId),

      walletBalanceInr:
        walletByUser.get(row.userId)?.balance.toString() ?? null,

      entitlement: entitlement
        ? {
            id: entitlement.id,
            paymentId: entitlement.paymentId,
            source: entitlement.source,
            grantedById: entitlement.grantedById,
            revokedAt: entitlement.revokedAt,
          }
        : null,

      entitlementPaymentIsConfirmedLifetimeMembership:
        Boolean(entitlement?.paymentId) &&
        confirmedIds.has(entitlement!.paymentId!),

      hasConfirmedLifetimePayment: confirmedIds.size > 0,
      hasPendingLifetimePayment: pendingUsers.has(row.userId),
    };

    const classification =
      classifyCreditActivationBatchMember(state);

    return {
      ...state,
      classification: classification.classification,
      proposedDebitInr: classification.proposedDebitInr,
      proposedDemoConversion:
        classification.proposedDemoConversion,
    };
  });

  return {
    members,
    snapshotHash: createCreditActivationBatchSnapshotHash(
      members,
      maximumLevel,
    ),
    networkCount: networkRows.length,
  };
}

export async function GET() {
  await connection();

  try {
    const admin = await getCurrentUser();

    if (
      !admin ||
      admin.role !== UserRole.SUPER_ADMIN ||
      admin.isDemo
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "FORBIDDEN",
          message:
            "Only a non-demo Super Admin can preview this batch.",
        },
        { status: 403 },
      );
    }

    const root = await prisma.user.findUnique({
      where: {
        id: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
      },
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
      return NextResponse.json(
        {
          success: false,
          error: "ROOT_VALIDATION_FAILED",
          message:
            "The configured network root could not be verified.",
        },
        { status: 409 },
      );
    }

    const snapshot = await readPreviewSnapshot();
    const members = snapshot.members;
    const maximumLevel =
      CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL;

    const classificationCounts = Object.fromEntries(
      CLASSIFICATIONS.map((classification) => [
        classification,
        members.filter(
          (member) =>
            member.classification === classification,
        ).length,
      ]),
    ) as Record<CreditActivationBatchClassification, number>;

    const paymentBackedActivationRepairCount =
      classificationCounts.PAYMENT_BACKED_ACTIVATION_REPAIR;
    const newActivationCount =
      classificationCounts.NEW_CREDIT_ACTIVATION_ELIGIBLE;
    const existingActivationGrantCount =
      classificationCounts.CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT;

    const newActivationEntitlementGrantCount =
      members.filter(
        (member) =>
          member.classification ===
            "NEW_CREDIT_ACTIVATION_ELIGIBLE" &&
          member.entitlement === null,
      ).length;

    const lifetimeGrantCount =
      existingActivationGrantCount +
      newActivationEntitlementGrantCount;

    const debitTotalInr = members.reduce((sum, member) => sum + member.proposedDebitInr, 0);
    const demoConversionCount = members.filter(
      (member) => member.proposedDemoConversion,
    ).length;

    const pendingPaymentProtectedCount =
      classificationCounts.PENDING_PAYMENT_PROTECTED;

    const manualReviewCount =
      classificationCounts.REVOKED_ENTITLEMENT_REVIEW +
      classificationCounts.INVALID_ENTITLEMENT_REVIEW;

    const eligible =
      members.length > 0 && manualReviewCount === 0;

    const expiresAt = Date.now() + 10 * 60 * 1000;

    const previewToken = eligible
      ? signPreview(
          admin.id,
          snapshot.snapshotHash,
          maximumLevel,
          expiresAt,
        )
      : null;

    return NextResponse.json({
      success: true,
      dryRun: true,
      databaseWrites: false,
      eligible,

      rootUserId: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
      maximumLevel,
      networkLevels: `1-${maximumLevel}`,

      summary: {
        networkCount: snapshot.networkCount,
        totalMembers: members.length,
        newActivationCount,
        paymentBackedActivationRepairCount,
        existingActivationGrantCount,
        newActivationEntitlementGrantCount,
        lifetimeGrantCount,
        activationFeeInr: CREDIT_ACTIVATION_BATCH_FEE_INR,
        debitTotalInr,
        demoConversionCount,
        pendingPaymentProtectedCount,
        manualReviewCount,
      },

      classificationCounts,

      snapshotHash: snapshot.snapshotHash,
      previewToken,

      expiresAt: previewToken
        ? new Date(expiresAt).toISOString()
        : null,

      message: manualReviewCount > 0
        ? "Manual review is required for revoked or invalid entitlements. No execution token was issued."
        : members.length === 0
          ? "No learner members were found in the Level 1-21 network. No execution token was issued."
          : "Level 1-21 preview generated successfully. No database records were changed.",
    });
  } catch (error) {
    console.error("Credit activation preview failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_FAILED",
        message:
          "Unable to generate the Credit Activation preview.",
      },
      { status: 500 },
    );
  }
}
