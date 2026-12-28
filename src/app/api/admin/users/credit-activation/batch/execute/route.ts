import { connection, NextResponse } from "next/server";
import {
  EntitlementSource,
  PaymentPurpose,
  PaymentStatus,
  Prisma,
  UserRole,
} from "@prisma/client";
import { createHmac, timingSafeEqual } from "node:crypto";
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

export const maxDuration = 60;

const CHUNK_SIZE = 50;

type NetworkRow = {
  userId: string;
  name: string;
  username: string | null;
  role: string;
  isDemo: boolean;
  networkLevel: number;
};

type TokenPayload = {
  adminId: string;
  snapshotHash: string;
  maximumLevel: number;
  expiresAt: number;
  signature: string;
};

type BatchMember = CreditActivationBatchMemberState & {
  classification: CreditActivationBatchClassification;
  proposedDebitInr: number;
  proposedDemoConversion: boolean;
};

type StoredMember = {
  state: CreditActivationBatchMemberState;
  classification: CreditActivationBatchClassification;
  proposedDebitInr: number;
  proposedDemoConversion: boolean;
};

type BatchManifest = {
  version: 1;
  status: "RUNNING" | "COMPLETED" | "FAILED";
  adminId: string;
  rootUserId: string;
  maximumLevel: number;
  snapshotHash: string;
  createdAt: string;
  updatedAt: string;
  nextIndex: number;
  chunkSize: number;
  networkCount: number;
  totalMembers: number;
  expected: {
    newActivationCount: number;
    paymentBackedActivationRepairCount: number;
    existingActivationGrantCount: number;
    newActivationEntitlementGrantCount: number;
    lifetimeGrantCount: number;
    debitTotalInr: number;
    demoConversionCount: number;
    pendingPaymentProtectedCount: number;
  };
  progress: {
    processedMembers: number;
    newActivationCount: number;
    paymentBackedActivationRepairCount: number;
    lifetimeGrantCount: number;
    debitTotalInr: number;
    demoConversionCount: number;
    pendingPaymentProtectedCount: number;
    auditRecordCount: number;
  };
  members: StoredMember[];
};

function signingSecret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) {
    throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  }
  return value;
}

function verifyToken(token: string): TokenPayload | null {
  try {
    const payload = JSON.parse(Buffer.from(token, "base64url").toString("utf8")) as TokenPayload;
    if (
      !payload ||
      typeof payload.adminId !== "string" ||
      typeof payload.snapshotHash !== "string" ||
      payload.maximumLevel !== CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL ||
      typeof payload.expiresAt !== "number" ||
      typeof payload.signature !== "string" ||
      payload.expiresAt <= Date.now()
    ) return null;

    const expected = createHmac("sha256", signingSecret())
      .update(`${payload.adminId}.${payload.snapshotHash}.${payload.maximumLevel}.${payload.expiresAt}`)
      .digest();
    const supplied = Buffer.from(payload.signature, "hex");
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function assertAdminAndRoot(tx: Prisma.TransactionClient, adminId: string) {
  const [admin, root] = await Promise.all([
    tx.user.findUnique({ where: { id: adminId }, select: { id: true, role: true, isDemo: true } }),
    tx.user.findUnique({ where: { id: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID }, select: { id: true, role: true, isDemo: true } }),
  ]);

  if (!admin || admin.role !== UserRole.SUPER_ADMIN || admin.isDemo) {
    throw new Error("ADMIN_ELIGIBILITY_CHANGED");
  }
  if (!root || root.role !== UserRole.SUPER_ADMIN || root.isDemo) {
    throw new Error("ROOT_VALIDATION_FAILED");
  }
}

async function readSnapshot(tx: Prisma.TransactionClient): Promise<{
  members: BatchMember[];
  snapshotHash: string;
  networkCount: number;
}> {
  const networkRows = await tx.$queryRaw<NetworkRow[]>`
    WITH RECURSIVE downline AS (
      SELECT child.id AS placement_id, child."userId" AS "userId",
             1::int AS "networkLevel", ARRAY[child.id]::text[] AS visited
      FROM "BinaryPlacement" root_placement
      JOIN "BinaryPlacement" child ON child."parentId" = root_placement.id
      WHERE root_placement."userId" = ${CREDIT_ACTIVATION_BATCH_ROOT_USER_ID}
      UNION ALL
      SELECT child.id AS placement_id, child."userId" AS "userId",
             parent."networkLevel" + 1 AS "networkLevel",
             parent.visited || child.id AS visited
      FROM "BinaryPlacement" child
      JOIN downline parent ON child."parentId" = parent.placement_id
      WHERE parent."networkLevel" < ${CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL}
        AND NOT (child.id = ANY(parent.visited))
    )
    SELECT member.id AS "userId", member.name, member.username,
           member.role::text AS role, member."isDemo", downline."networkLevel"
    FROM downline
    JOIN "User" member ON member.id = downline."userId"
    ORDER BY downline."networkLevel", member.id
  `;

  const learners = networkRows.filter((row) => row.role === "LEARNER");
  const userIds = learners.map((row) => row.userId);
  if (!userIds.length) {
    return {
      members: [],
      snapshotHash: createCreditActivationBatchSnapshotHash([], CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL),
      networkCount: networkRows.length,
    };
  }

  await tx.$queryRaw`
    SELECT "id" FROM "User"
    WHERE "id" IN (${Prisma.join(userIds)})
    ORDER BY "id" FOR UPDATE
  `;

  const [activations, entitlements, payments, wallets] = await Promise.all([
    tx.creditActivation.findMany({ where: { userId: { in: userIds } }, select: { userId: true } }),
    tx.entitlement.findMany({
      where: { userId: { in: userIds } },
      select: { id: true, userId: true, paymentId: true, source: true, grantedById: true, revokedAt: true },
    }),
    tx.payment.findMany({
      where: { userId: { in: userIds }, purpose: PaymentPurpose.LIFETIME_MEMBERSHIP },
      select: { id: true, userId: true, status: true },
    }),
    tx.creditWallet.findMany({ where: { userId: { in: userIds } }, select: { userId: true, balance: true } }),
  ]);

  const activationSet = new Set(activations.map((item) => item.userId));
  const entitlementByUser = new Map(entitlements.map((item) => [item.userId, item]));
  const walletByUser = new Map(wallets.map((item) => [item.userId, item]));
  const confirmedByUser = new Map<string, Set<string>>();
  const pendingUsers = new Set<string>();

  for (const payment of payments) {
    if (payment.status === PaymentStatus.CONFIRMED) {
      const ids = confirmedByUser.get(payment.userId) ?? new Set<string>();
      ids.add(payment.id);
      confirmedByUser.set(payment.userId, ids);
    } else if (
      payment.status === PaymentStatus.PENDING ||
      payment.status === PaymentStatus.UNDER_REVIEW
    ) {
      pendingUsers.add(payment.userId);
    }
  }

  const members: BatchMember[] = learners.map((row) => {
    const entitlement = entitlementByUser.get(row.userId) ?? null;
    const confirmedIds = confirmedByUser.get(row.userId) ?? new Set<string>();

    const state: CreditActivationBatchMemberState = {
      userId: row.userId,
      name: row.name,
      username: row.username,
      role: row.role,
      networkLevel: Number(row.networkLevel),
      isDemo: row.isDemo,
      hasCreditActivation: activationSet.has(row.userId),
      walletBalanceInr: walletByUser.get(row.userId)?.balance.toString() ?? null,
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
        Boolean(entitlement?.paymentId) && confirmedIds.has(entitlement!.paymentId!),
      hasConfirmedLifetimePayment: confirmedIds.size > 0,
      hasPendingLifetimePayment: pendingUsers.has(row.userId),
    };

    const classification = classifyCreditActivationBatchMember(state);
    return {
      ...state,
      classification: classification.classification,
      proposedDebitInr: classification.proposedDebitInr,
      proposedDemoConversion: classification.proposedDemoConversion,
    };
  });

  return {
    members,
    snapshotHash: createCreditActivationBatchSnapshotHash(members, CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL),
    networkCount: networkRows.length,
  };
}

async function readChunkStates(
  tx: Prisma.TransactionClient,
  storedMembers: StoredMember[],
): Promise<Map<string, CreditActivationBatchMemberState>> {
  const userIds = storedMembers.map((member) => member.state.userId);
  if (!userIds.length) return new Map();

  await tx.$queryRaw`
    SELECT "id" FROM "User"
    WHERE "id" IN (${Prisma.join(userIds)})
    ORDER BY "id" FOR UPDATE
  `;

  const [users, activations, entitlements, payments, wallets] = await Promise.all([
    tx.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, name: true, username: true, role: true, isDemo: true },
    }),
    tx.creditActivation.findMany({ where: { userId: { in: userIds } }, select: { userId: true } }),
    tx.entitlement.findMany({
      where: { userId: { in: userIds } },
      select: { id: true, userId: true, paymentId: true, source: true, grantedById: true, revokedAt: true },
    }),
    tx.payment.findMany({
      where: { userId: { in: userIds }, purpose: PaymentPurpose.LIFETIME_MEMBERSHIP },
      select: { id: true, userId: true, status: true },
    }),
    tx.creditWallet.findMany({ where: { userId: { in: userIds } }, select: { userId: true, balance: true } }),
  ]);

  const userById = new Map(users.map((user) => [user.id, user]));
  const activationSet = new Set(activations.map((item) => item.userId));
  const entitlementByUser = new Map(entitlements.map((item) => [item.userId, item]));
  const walletByUser = new Map(wallets.map((item) => [item.userId, item]));
  const confirmedByUser = new Map<string, Set<string>>();
  const pendingUsers = new Set<string>();

  for (const payment of payments) {
    if (payment.status === PaymentStatus.CONFIRMED) {
      const ids = confirmedByUser.get(payment.userId) ?? new Set<string>();
      ids.add(payment.id);
      confirmedByUser.set(payment.userId, ids);
    } else if (
      payment.status === PaymentStatus.PENDING ||
      payment.status === PaymentStatus.UNDER_REVIEW
    ) {
      pendingUsers.add(payment.userId);
    }
  }

  const result = new Map<string, CreditActivationBatchMemberState>();
  for (const stored of storedMembers) {
    const expected = stored.state;
    const user = userById.get(expected.userId);
    if (!user || user.role !== UserRole.LEARNER) throw new Error("MEMBER_ELIGIBILITY_CHANGED");

    const entitlement = entitlementByUser.get(expected.userId) ?? null;
    const confirmedIds = confirmedByUser.get(expected.userId) ?? new Set<string>();

    result.set(expected.userId, {
      userId: expected.userId,
      name: user.name,
      username: user.username,
      role: String(user.role),
      networkLevel: expected.networkLevel,
      isDemo: user.isDemo,
      hasCreditActivation: activationSet.has(expected.userId),
      walletBalanceInr: walletByUser.get(expected.userId)?.balance.toString() ?? null,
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
        Boolean(entitlement?.paymentId) && confirmedIds.has(entitlement!.paymentId!),
      hasConfirmedLifetimePayment: confirmedIds.size > 0,
      hasPendingLifetimePayment: pendingUsers.has(expected.userId),
    });
  }
  return result;
}

function toStoredMember(member: BatchMember): StoredMember {
  return {
    state: member,
    classification: member.classification,
    proposedDebitInr: member.proposedDebitInr,
    proposedDemoConversion: member.proposedDemoConversion,
  };
}

function getManifest(metadata: Prisma.JsonValue | null): BatchManifest {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("BATCH_MANIFEST_INVALID");
  }
  const manifest = metadata as unknown as BatchManifest;
  if (
    manifest.version !== 1 ||
    !Array.isArray(manifest.members) ||
    manifest.maximumLevel !== CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL ||
    manifest.members.some((member) => !member?.state || !Number.isInteger(member.state.networkLevel) || member.state.networkLevel < 1 || member.state.networkLevel > CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL) ||
    !manifest.progress ||
    typeof manifest.nextIndex !== "number"
  ) throw new Error("BATCH_MANIFEST_INVALID");
  return manifest;
}

function jsonMetadata(value: BatchManifest): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

async function startBatch(adminId: string, previewToken: string) {
  const token = verifyToken(previewToken);
  if (!token || token.adminId !== adminId || token.maximumLevel !== CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL) {
    throw new Error("PREVIEW_TOKEN_INVALID");
  }

  return prisma.$transaction(async (tx) => {
    await assertAdminAndRoot(tx, adminId);

    // Serialize starts for this exact preview snapshot and make start idempotent.
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${adminId} FOR UPDATE`;

    const existing = await tx.auditLog.findFirst({
      where: {
        action: "CREDIT_ACTIVATION_BATCH_STARTED",
        entityType: "CreditActivationBatch",
        entityId: token.snapshotHash,
        actorId: adminId,
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, metadata: true },
    });

    if (existing) {
      const manifest = getManifest(existing.metadata);
      return {
        batchId: existing.id,
        status: manifest.status,
        nextIndex: manifest.nextIndex,
        totalMembers: manifest.totalMembers,
        chunkSize: manifest.chunkSize,
        progress: manifest.progress,
        resumedExistingBatch: true,
      };
    }

    const snapshot = await readSnapshot(tx);
    if (snapshot.snapshotHash !== token.snapshotHash) throw new Error("COHORT_SNAPSHOT_CHANGED");

    const manualReviewCount = snapshot.members.filter(
      (member) =>
        member.classification === "REVOKED_ENTITLEMENT_REVIEW" ||
        member.classification === "INVALID_ENTITLEMENT_REVIEW",
    ).length;
    if (manualReviewCount > 0) throw new Error("MANUAL_REVIEW_REQUIRED");

    const newActivationCount = snapshot.members.filter(
      (member) => member.classification === "NEW_CREDIT_ACTIVATION_ELIGIBLE",
    ).length;
    const paymentBackedActivationRepairCount = snapshot.members.filter((member) => member.classification === "PAYMENT_BACKED_ACTIVATION_REPAIR").length;
    const existingActivationGrantCount = snapshot.members.filter(
      (member) => member.classification === "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT",
    ).length;
    const newActivationEntitlementGrantCount = snapshot.members.filter(
      (member) =>
        member.classification === "NEW_CREDIT_ACTIVATION_ELIGIBLE" &&
        member.entitlement === null,
    ).length;
    const lifetimeGrantCount =
      existingActivationGrantCount + newActivationEntitlementGrantCount;
    const debitTotalInr = newActivationCount * CREDIT_ACTIVATION_BATCH_FEE_INR;
    const demoConversionCount = snapshot.members.filter(
      (member) => member.proposedDemoConversion,
    ).length;
    const pendingPaymentProtectedCount = snapshot.members.filter(
      (member) => member.classification === "PENDING_PAYMENT_PROTECTED",
    ).length;



    const repairUsernames = snapshot.members.filter((member) => member.classification === "PAYMENT_BACKED_ACTIVATION_REPAIR").map((member) => member.username?.trim().toLowerCase() ?? "").sort();
    if (CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL !== 21 || snapshot.networkCount !== 5550 || snapshot.members.length !== 5549 || newActivationCount !== 535 || paymentBackedActivationRepairCount !== 2 || JSON.stringify(repairUsernames) !== JSON.stringify(["fatmunish", "vahid0787"]) || existingActivationGrantCount !== 0 || newActivationEntitlementGrantCount !== 535 || lifetimeGrantCount !== 535 || debitTotalInr !== 107000 || demoConversionCount !== 0 || pendingPaymentProtectedCount !== 0 || manualReviewCount !== 0) throw new Error("COHORT_SNAPSHOT_CHANGED");

    const now = new Date().toISOString();
    const manifest: BatchManifest = {
      version: 1,
      status: "RUNNING",
      adminId,
      rootUserId: CREDIT_ACTIVATION_BATCH_ROOT_USER_ID,
      maximumLevel: CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL,
      snapshotHash: snapshot.snapshotHash,
      createdAt: now,
      updatedAt: now,
      nextIndex: 0,
      chunkSize: CHUNK_SIZE,
      networkCount: snapshot.networkCount,
      totalMembers: snapshot.members.length,
      expected: {
        newActivationCount,
        paymentBackedActivationRepairCount,
        existingActivationGrantCount,
        newActivationEntitlementGrantCount,
        lifetimeGrantCount,
        debitTotalInr,
        demoConversionCount,
        pendingPaymentProtectedCount,
      },
      progress: {
        processedMembers: 0,
        newActivationCount: 0,
        paymentBackedActivationRepairCount: 0,
        lifetimeGrantCount: 0,
        debitTotalInr: 0,
        demoConversionCount: 0,
        pendingPaymentProtectedCount: 0,
        auditRecordCount: 0,
      },
      members: snapshot.members.map(toStoredMember),
    };

    const record = await tx.auditLog.create({
      data: {
        actorId: adminId,
        action: "CREDIT_ACTIVATION_BATCH_STARTED",
        entityType: "CreditActivationBatch",
        entityId: snapshot.snapshotHash,
        metadata: jsonMetadata(manifest),
      },
      select: { id: true },
    });

    return {
      batchId: record.id,
      status: manifest.status,
      nextIndex: manifest.nextIndex,
      totalMembers: manifest.totalMembers,
      chunkSize: manifest.chunkSize,
      progress: manifest.progress,
      resumedExistingBatch: false,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 30000, timeout: 60000 });
}

async function continueBatch(adminId: string, batchId: string) {
  if (!batchId || batchId.length > 128) throw new Error("BATCH_ID_INVALID");

  return prisma.$transaction(async (tx) => {
    await assertAdminAndRoot(tx, adminId);

    await tx.$queryRaw`
      SELECT "id" FROM "AuditLog"
      WHERE "id" = ${batchId}
      FOR UPDATE
    `;

    const record = await tx.auditLog.findUnique({
      where: { id: batchId },
      select: { id: true, actorId: true, action: true, entityType: true, metadata: true },
    });

    if (
      !record ||
      record.action !== "CREDIT_ACTIVATION_BATCH_STARTED" ||
      record.entityType !== "CreditActivationBatch" ||
      record.actorId !== adminId
    ) throw new Error("BATCH_NOT_FOUND");

    const manifest = getManifest(record.metadata);
    if (manifest.adminId !== adminId || manifest.rootUserId !== CREDIT_ACTIVATION_BATCH_ROOT_USER_ID || manifest.maximumLevel !== CREDIT_ACTIVATION_BATCH_EXECUTION_MAX_LEVEL) {
      throw new Error("BATCH_NOT_AUTHORIZED");
    }
    if (manifest.status === "COMPLETED") {
      return { batchId, status: "COMPLETED", done: true, nextIndex: manifest.nextIndex, totalMembers: manifest.totalMembers, progress: manifest.progress, expected: manifest.expected };
    }
    if (manifest.status !== "RUNNING") throw new Error("BATCH_NOT_RUNNING");

    const start = manifest.nextIndex;
    const end = Math.min(start + manifest.chunkSize, manifest.totalMembers);
    if (start < 0 || start > manifest.totalMembers || end <= start) {
      throw new Error("BATCH_PROGRESS_INVALID");
    }

    const chunk = manifest.members.slice(start, end);
    const currentStates = await readChunkStates(tx, chunk);

    let chunkNewActivations = 0;
    let chunkPaymentBackedActivationRepairs = 0;
    let chunkLifetimeGrants = 0;
    let chunkDebitTotal = 0;
    let chunkDemoConversions = 0;
    let chunkPendingProtected = 0;
    const auditRows: Prisma.AuditLogCreateManyInput[] = [];

    for (const stored of chunk) {
      const member = stored.state;
      const current = currentStates.get(member.userId);
      if (!current) throw new Error("MEMBER_ELIGIBILITY_CHANGED");

      const expectedHash = createCreditActivationBatchSnapshotHash([member], manifest.maximumLevel);
      const currentHash = createCreditActivationBatchSnapshotHash([current], manifest.maximumLevel);
      if (expectedHash !== currentHash) throw new Error("MEMBER_SNAPSHOT_CHANGED");

      const currentClassification = classifyCreditActivationBatchMember(current);
      if (currentClassification.classification !== stored.classification) {
        throw new Error("MEMBER_CLASSIFICATION_CHANGED");
      }

      if (stored.classification === "PENDING_PAYMENT_PROTECTED") {
        chunkPendingProtected += 1;
        continue;
      }

      let activationId: string | null = null;
      let transactionId: string | null = null;
      let entitlementId = current.entitlement?.id ?? null;
      let balanceBefore: Prisma.Decimal | null = null;
      let balanceAfter: Prisma.Decimal | null = null;

      if (stored.classification === "NEW_CREDIT_ACTIVATION_ELIGIBLE") {
        const wallet = await tx.creditWallet.upsert({
          where: { userId: member.userId },
          create: { userId: member.userId, balance: new Prisma.Decimal(0) },
          update: {},
          select: { id: true },
        });
        await tx.$queryRaw`SELECT "id" FROM "CreditWallet" WHERE "id" = ${wallet.id} FOR UPDATE`;
        const currentWallet = await tx.creditWallet.findUniqueOrThrow({
          where: { id: wallet.id },
          select: { balance: true },
        });

        balanceBefore = currentWallet.balance;
        balanceAfter = balanceBefore.minus(CREDIT_ACTIVATION_BATCH_FEE_INR);

        const activation = await tx.creditActivation.create({
          data: {
            userId: member.userId,
            activatedById: adminId,
            feeAmount: new Prisma.Decimal(CREDIT_ACTIVATION_BATCH_FEE_INR),
            currency: "INR",
          },
          select: { id: true },
        });
        activationId = activation.id;

        const transaction = await tx.creditTransaction.create({
          data: {
            userId: member.userId,
            walletId: wallet.id,
            activationId,
            type: "ADMIN_DEBIT",
            amount: new Prisma.Decimal(CREDIT_ACTIVATION_BATCH_FEE_INR).negated(),
            balanceBefore,
            balanceAfter,
            description: "Credit Activation membership fee - level 1–21 resumable batch",
          },
          select: { id: true },
        });
        transactionId = transaction.id;

        await tx.creditWallet.update({
          where: { id: wallet.id },
          data: { balance: balanceAfter },
        });

        chunkNewActivations += 1;
        chunkDebitTotal += CREDIT_ACTIVATION_BATCH_FEE_INR;
      } else if (stored.classification === "PAYMENT_BACKED_ACTIVATION_REPAIR") {
        if (!entitlementId || current.entitlement?.source !== "PAYMENT" || !current.entitlement.paymentId || !current.entitlementPaymentIsConfirmedLifetimeMembership) throw new Error("PAYMENT_BACKED_REPAIR_ENTITLEMENT_INVALID");
        const activation = await tx.creditActivation.create({ data: { userId: member.userId, activatedById: adminId, feeAmount: new Prisma.Decimal(0), currency: "INR" }, select: { id: true } });
        activationId = activation.id;
        chunkPaymentBackedActivationRepairs += 1;
        auditRows.push({ actorId: adminId, action: "CREDIT_ACTIVATION_REPAIRED_FROM_CONFIRMED_PAYMENT", entityType: "CreditActivation", entityId: activationId, metadata: { userId: member.userId, paymentId: current.entitlement.paymentId, entitlementId, feeAmountInr: 0, batchId } });
      } else if (stored.classification === "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT") {
        const existing = await tx.creditActivation.findUnique({
          where: { userId: member.userId },
          select: { id: true },
        });
        if (!existing) throw new Error("ACTIVATION_STATE_CHANGED");
        activationId = existing.id;
      } else if (stored.classification === "ALREADY_HAS_LIFETIME_ACCESS") {
        if (current.hasCreditActivation) {
          const existing = await tx.creditActivation.findUnique({
            where: { userId: member.userId },
            select: { id: true },
          });
          activationId = existing?.id ?? null;
        }
      }

      if (
        (stored.classification === "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT" ||
          stored.classification === "NEW_CREDIT_ACTIVATION_ELIGIBLE") &&
        !entitlementId
      ) {
        const entitlement = await tx.entitlement.create({
          data: {
            userId: member.userId,
            paymentId: null,
            source: EntitlementSource.ADMIN,
            grantedById: adminId,
            reason:
              stored.classification === "CREDIT_ACTIVATION_NEEDS_LIFETIME_GRANT"
                ? "Lifetime access granted with existing Credit Activation in level 1–21 batch."
                : "Lifetime access granted with Credit Activation in level 1–21 batch.",
          },
          select: { id: true },
        });
        entitlementId = entitlement.id;
        chunkLifetimeGrants += 1;
        auditRows.push({
          actorId: adminId,
          action: "ADMIN_LIFETIME_ENTITLEMENT_GRANTED",
          entityType: "Entitlement",
          entityId: entitlement.id,
          metadata: {
            userId: member.userId,
            activationId,
            reason: stored.classification,
            debitAmountInr: stored.proposedDebitInr,
            batchId,
          },
        });
      }

      if (stored.proposedDemoConversion) {
        await tx.user.update({
          where: { id: member.userId },
          data: { isDemo: false },
        });
        chunkDemoConversions += 1;
        auditRows.push({
          actorId: adminId,
          action: "DEMO_USER_CONVERTED_TO_GENUINE",
          entityType: "User",
          entityId: member.userId,
          metadata: {
            userId: member.userId,
            reason: "CREDIT_ACTIVATION_LEVEL_1_21_BATCH",
            activationId,
            batchId,
          },
        });
      }

      if (stored.classification === "NEW_CREDIT_ACTIVATION_ELIGIBLE") {
        auditRows.push({
          actorId: adminId,
          action: "CREDIT_ACTIVATION_CREATED",
          entityType: "CreditActivation",
          entityId: activationId!,
          metadata: {
            userId: member.userId,
            transactionId,
            entitlementId,
            amountInr: CREDIT_ACTIVATION_BATCH_FEE_INR,
            balanceBefore: balanceBefore?.toString(),
            balanceAfter: balanceAfter?.toString(),
            activationType: "LEVEL_1_21_BATCH",
            demoConverted: member.isDemo,
            batchId,
          },
        });
      }
    }

    if (auditRows.length) {
      const auditResult = await tx.auditLog.createMany({ data: auditRows });
      manifest.progress.auditRecordCount += auditResult.count;
    }

    const processedCount = end - start;
    manifest.nextIndex = end;
    manifest.updatedAt = new Date().toISOString();
    manifest.progress.processedMembers += processedCount;
    manifest.progress.newActivationCount += chunkNewActivations;
    manifest.progress.paymentBackedActivationRepairCount += chunkPaymentBackedActivationRepairs;
    manifest.progress.lifetimeGrantCount += chunkLifetimeGrants;
    manifest.progress.debitTotalInr += chunkDebitTotal;
    manifest.progress.demoConversionCount += chunkDemoConversions;
    manifest.progress.pendingPaymentProtectedCount += chunkPendingProtected;

    const done = end >= manifest.totalMembers;
    if (done) {
      const exact =
        manifest.progress.processedMembers === manifest.totalMembers &&
        manifest.progress.newActivationCount === manifest.expected.newActivationCount &&
        manifest.progress.paymentBackedActivationRepairCount === manifest.expected.paymentBackedActivationRepairCount &&
        manifest.progress.lifetimeGrantCount === manifest.expected.lifetimeGrantCount &&
        manifest.progress.debitTotalInr === manifest.expected.debitTotalInr &&
        manifest.progress.demoConversionCount === manifest.expected.demoConversionCount &&
        manifest.progress.pendingPaymentProtectedCount === manifest.expected.pendingPaymentProtectedCount;

      if (!exact) throw new Error("BATCH_FINAL_TOTALS_MISMATCH");
      manifest.status = "COMPLETED";
      await tx.auditLog.create({
        data: {
          actorId: adminId,
          action: "CREDIT_ACTIVATION_BATCH_COMPLETED",
          entityType: "CreditActivationBatch",
          entityId: batchId,
          metadata: {
            batchId,
            snapshotHash: manifest.snapshotHash,
            rootUserId: manifest.rootUserId,
            maximumLevel: manifest.maximumLevel,
            networkCount: manifest.networkCount,
            totalMembers: manifest.totalMembers,
            ...manifest.progress,
          },
        },
      });
      manifest.progress.auditRecordCount += 1;
    }

    await tx.auditLog.update({
      where: { id: batchId },
      data: { metadata: jsonMetadata(manifest) },
    });

    return {
      batchId,
      status: manifest.status,
      done,
      processedThisRequest: processedCount,
      nextIndex: manifest.nextIndex,
      totalMembers: manifest.totalMembers,
      remainingMembers: manifest.totalMembers - manifest.nextIndex,
      chunkSize: manifest.chunkSize,
      progress: manifest.progress,
      expected: manifest.expected,
      snapshotHash: manifest.snapshotHash,
      rewardsNote: "This batch does not trigger referral or binary milestone rewards.",
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 30000, timeout: 60000 });
}

export async function POST(request: Request) {
  await connection();

  try {
    const admin = await getCurrentUser();
    if (!admin || admin.role !== UserRole.SUPER_ADMIN || admin.isDemo) {
      return NextResponse.json(
        { success: false, error: "Only a non-demo Super Admin can execute this batch." },
        { status: 403 },
      );
    }

    const body = await request.json().catch(() => null) as
      | { action?: "start" | "continue"; confirm?: boolean; previewToken?: string; batchId?: string }
      | null;

    if (body?.action === "start") {
      if (body.confirm !== true || typeof body.previewToken !== "string") {
        return NextResponse.json(
          { success: false, error: "Explicit confirmation and a valid preview token are required to start." },
          { status: 400 },
        );
      }
      const result = await startBatch(admin.id, body.previewToken);
      return NextResponse.json({
        success: true,
        message: result.resumedExistingBatch
          ? "Existing batch manifest found; resume from the saved progress."
          : "Batch manifest created. No members have been processed yet.",
        ...result,
      }, { status: 200 });
    }

    if (body?.action === "continue") {
      if (typeof body.batchId !== "string") {
        return NextResponse.json({ success: false, error: "A valid batchId is required." }, { status: 400 });
      }
      const result = await continueBatch(admin.id, body.batchId);
      return NextResponse.json({
        success: true,
        message: result.done ? "Credit Activation batch completed." : "Chunk committed successfully.",
        ...result,
      }, { status: 200 });
    }

    return NextResponse.json(
      { success: false, error: "Use action 'start' with a preview token or action 'continue' with a batchId." },
      { status: 400 },
    );
  } catch (error) {
    console.error("Credit Activation resumable batch failed:", error);
    const message = error instanceof Error ? error.message : "";

    const conflictMessages = [
      "PREVIEW_TOKEN_INVALID",
      "COHORT_SNAPSHOT_CHANGED",
      "MANUAL_REVIEW_REQUIRED",
      "APPROVED_COHORT_TOTALS_MISMATCH",
      "ADMIN_ELIGIBILITY_CHANGED",
      "ROOT_VALIDATION_FAILED",
      "BATCH_MANIFEST_INVALID",
      "BATCH_NOT_FOUND",
      "BATCH_NOT_AUTHORIZED",
      "BATCH_NOT_RUNNING",
      "BATCH_PROGRESS_INVALID",
      "MEMBER_ELIGIBILITY_CHANGED",
      "MEMBER_SNAPSHOT_CHANGED",
      "MEMBER_CLASSIFICATION_CHANGED",
      "ACTIVATION_STATE_CHANGED",
      "BATCH_FINAL_TOTALS_MISMATCH",
      "PAYMENT_BACKED_REPAIR_ENTITLEMENT_INVALID",
    ];

    if (conflictMessages.includes(message)) {
      return NextResponse.json({
        success: false,
        error: message,
        message: "This request made no partial changes. The current chunk was rolled back. Review the batch state before retrying.",
      }, { status: 409 });
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034", "P2028"].includes(error.code)
    ) {
      return NextResponse.json({
        success: false,
        error: error.code,
        message: "The current chunk was rolled back because of a database conflict. The saved manifest can be checked before resuming.",
      }, { status: 409 });
    }

    return NextResponse.json({
      success: false,
      error: "BATCH_REQUEST_FAILED",
      message: "The current request failed. Check the server log and saved batch manifest before retrying.",
    }, { status: 500 });
  }
}
