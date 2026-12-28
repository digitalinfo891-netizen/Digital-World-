import { connection, NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { PaymentPurpose, PaymentStatus, UserRole } from "@prisma/client";
import {
  classifyCreditActivationBatchMember,
  createCreditActivationBatchSnapshotHash,
  CREDIT_ACTIVATION_BATCH_FEE_INR,
  CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL,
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
  hasLifetimeAccess: boolean;
  proposedDebitInr: number;
  proposedDemoConversion: boolean;
  reason: string;
};

function signingSecret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  return value;
}

function createPreviewToken(adminId: string, snapshotHash: string, expiresAt: number, maximumLevel: number): string {
  const signature = createHmac("sha256", signingSecret())
    .update(`${adminId}.${snapshotHash}.${maximumLevel}.${expiresAt}`)
    .digest("hex");
  return Buffer.from(JSON.stringify({ adminId, snapshotHash, maximumLevel, expiresAt, signature })).toString("base64url");
}

const CLASSIFICATION_KEYS: CreditActivationBatchClassification[] = [
  "ALREADY_HAS_LIFETIME_ACCESS",
  "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT",
  "NEW_CREDIT_ACTIVATION_ELIGIBLE",
  "PAYMENT_BACKED_ACTIVATION_REPAIR",
  "PENDING_PAYMENT_PROTECTED",
  "REVOKED_ENTITLEMENT_REVIEW",
  "INVALID_ENTITLEMENT_REVIEW",
];

export async function GET() {
  await connection();

  try {
    const admin = await getCurrentUser();
    if (!admin || admin.role !== UserRole.SUPER_ADMIN || admin.isDemo) {
      return NextResponse.json(
        {
          success: false,
          error: "FORBIDDEN",
          message: "Only a non-demo Super Admin can preview this operation.",
        },
        { status: 403 },
      );
    }

    const root = await prisma.user.findUnique({
      where: { id: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID },
      select: { id: true, role: true, isDemo: true },
    });

    if (!root || root.role !== UserRole.SUPER_ADMIN || root.isDemo) {
      return NextResponse.json(
        {
          success: false,
          error: "ROOT_VALIDATION_FAILED",
          message: "The configured network root could not be verified.",
        },
        { status: 409 },
      );
    }

    // Read the complete downline, including demo users and non-learners.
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
        WHERE root_placement."userId" = ${CREDIT_ACTIVATION_BATCH_ROOT_USER_ID}

        UNION ALL

        SELECT
          child.id AS placement_id,
          child."userId" AS "userId",
          parent."networkLevel" + 1 AS "networkLevel",
          parent.visited || child.id AS visited
        FROM "BinaryPlacement" child
        JOIN downline parent
          ON child."parentId" = parent.placement_id
        WHERE parent."networkLevel" < ${CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL}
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

    const learnerRows = networkRows.filter((row) => row.role === "LEARNER");
    const userIds = learnerRows.map((row) => row.userId);

    if (userIds.length === 0) {
      return NextResponse.json({
        success: true,
        dryRun: true,
        databaseWrites: false,
        eligibleForExecution: false,
        snapshotHash: createCreditActivationBatchSnapshotHash([], CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL),
        network: {
          rootUserId: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
          maximumLevel: CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL,
          totalDownlinePlacements: networkRows.length,
          eligibleLearnersIncludingDemo: 0,
          includedDemoLearners: 0,
          excludedNonLearners: networkRows.length,
        },
        summary: {
          totalMembers: 0,
          classifications: Object.fromEntries(CLASSIFICATION_KEYS.map((key) => [key, 0])),
          proposedNewActivations: 0,
          proposedExistingActivationGrants: 0,
          proposedTotalDebitInr: 0,
          proposedDemoConversions: 0,
          manualReviewCount: 0,
        },
        levels: [],
        members: [],
        message: "No learner members were found in the network. No database records were changed.",
      });
    }

    const [activations, entitlements, payments, wallets] = await Promise.all([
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
        select: { id: true, userId: true, status: true },
      }),
      prisma.creditWallet.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, balance: true },
      }),
    ]);

    const activationSet = new Set(activations.map((item) => item.userId));
    const entitlementByUser = new Map(entitlements.map((item) => [item.userId, item]));
    const walletByUser = new Map(wallets.map((item) => [item.userId, item]));

    const confirmedPaymentIdsByUser = new Map<string, Set<string>>();
    const pendingPaymentSet = new Set<string>();

    for (const payment of payments) {
      if (payment.status === PaymentStatus.CONFIRMED) {
        const ids = confirmedPaymentIdsByUser.get(payment.userId) ?? new Set<string>();
        ids.add(payment.id);
        confirmedPaymentIdsByUser.set(payment.userId, ids);
      } else if (
        payment.status === PaymentStatus.PENDING ||
        payment.status === PaymentStatus.UNDER_REVIEW
      ) {
        pendingPaymentSet.add(payment.userId);
      }
    }

    const members: PreviewMember[] = learnerRows.map((row) => {
      const entitlement = entitlementByUser.get(row.userId) ?? null;
      const confirmedPaymentIds = confirmedPaymentIdsByUser.get(row.userId) ?? new Set<string>();
      const wallet = walletByUser.get(row.userId) ?? null;

      const state: CreditActivationBatchMemberState = {
        userId: row.userId,
        name: row.name,
        username: row.username,
        role: row.role,
        networkLevel: Number(row.networkLevel),
        isDemo: row.isDemo,
        hasCreditActivation: activationSet.has(row.userId),
        walletBalanceInr: wallet?.balance.toString() ?? null,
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
          Boolean(entitlement?.paymentId) && confirmedPaymentIds.has(entitlement!.paymentId!),
        hasConfirmedLifetimePayment: confirmedPaymentIds.size > 0,
        hasPendingLifetimePayment: pendingPaymentSet.has(row.userId),
      };

      const result = classifyCreditActivationBatchMember(state);
      return {
        ...state,
        classification: result.classification,
        hasLifetimeAccess: result.hasLifetimeAccess,
        proposedDebitInr: result.proposedDebitInr,
        proposedDemoConversion: result.proposedDemoConversion,
        reason: result.reason,
      };
    });

    const countClassification = (items: PreviewMember[]) =>
      Object.fromEntries(
        CLASSIFICATION_KEYS.map((key) => [
          key,
          items.filter((item) => item.classification === key).length,
        ]),
      );

    const levels = Array.from(
      { length: CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL },
      (_, index) => {
        const networkLevel = index + 1;
        const levelMembers = members.filter((member) => member.networkLevel === networkLevel);
        return {
          networkLevel,
          memberCount: levelMembers.length,
          demoMembers: levelMembers.filter((member) => member.isDemo).length,
          proposedDemoConversions: levelMembers.filter((member) => member.proposedDemoConversion).length,
          classifications: countClassification(levelMembers),
          proposedDebitInr: levelMembers.reduce((sum, member) => sum + member.proposedDebitInr, 0),
        };
      },
    );

    const classificationCounts = countClassification(members);
    const proposedNewActivations = classificationCounts.NEW_CREDIT_ACTIVATION_ELIGIBLE;
    const proposedExistingActivationGrants =
      classificationCounts.CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT;
    const proposedTotalDebitInr = members.reduce((sum, member) => sum + member.proposedDebitInr, 0);
    const proposedDemoConversions = members.filter((member) => member.proposedDemoConversion).length;
    const includedDemoLearners = members.filter((member) => member.isDemo).length;
    const excludedNonLearners = networkRows.filter((member) => member.role !== "LEARNER").length;
    const manualReviewCount =
      classificationCounts.REVOKED_ENTITLEMENT_REVIEW +
      classificationCounts.INVALID_ENTITLEMENT_REVIEW;

    const snapshotHash = createCreditActivationBatchSnapshotHash(members, CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL);
    const eligibleForExecution = members.length > 0 && manualReviewCount === 0;
    const tokenExpiresAt = Date.now() + 15 * 60 * 1000;
    const previewToken = eligibleForExecution
      ? createPreviewToken(admin.id, snapshotHash, tokenExpiresAt, CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL)
      : null;

    return NextResponse.json({
      success: true,
      dryRun: true,
      databaseWrites: false,
      eligibleForExecution,
      previewToken,
      tokenExpiresAt: previewToken ? new Date(tokenExpiresAt).toISOString() : null,
      snapshotHash,
      network: {
        rootUserId: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
        maximumLevel: CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL,
        totalDownlinePlacements: networkRows.length,
        eligibleLearnersIncludingDemo: members.length,
        includedDemoLearners,
        excludedNonLearners,
      },
      policy: {
        activationFeeInr: CREDIT_ACTIVATION_BATCH_FEE_INR,
        existingCreditActivationDebitInr: 0,
        existingLifetimeAccessDebitInr: 0,
        missingWalletAction: "CREATE_ZERO_BALANCE_WALLET_AND_DEBIT",
        insufficientWalletAction: "ALLOW_NEGATIVE_BALANCE_AND_DEBIT",
        pendingPaymentAction: "PROTECT",
        revokedEntitlementAction: "MANUAL_REVIEW",
        invalidEntitlementAction: "MANUAL_REVIEW",
        demoConversionAction: "CONVERT_DEMO_USERS_WHEN_CREDIT_ACTIVATION_AND_LIFETIME_ACCESS_EXIST",
        automaticExecutionEnabled: false,
        previewTokenLifetimeMinutes: 15,
      },
      summary: {
        totalMembers: members.length,
        classifications: classificationCounts,
        proposedNewActivations,
        proposedExistingActivationGrants,
        proposedTotalDebitInr,
        proposedDemoConversions,
        manualReviewCount,
      },
      levels,
      members,
      message: eligibleForExecution
        ? "Read-only preview completed. No database records were changed. A signed, short-lived token is available for a separately confirmed execution request."
        : "Read-only preview completed. No database records were changed. Manual-review records must be resolved before execution can be enabled.",
    });
  } catch (error) {
    console.error("Lifetime network preview failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: "PREVIEW_FAILED",
        message: "Unable to generate the lifetime network preview.",
      },
      { status: 500 },
    );
  }
}
