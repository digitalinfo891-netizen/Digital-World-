
import { NextResponse } from "next/server";
import {
  Prisma,
  RewardConversionCategory,
  RewardLedgerType,
  UserRole,
} from "@prisma/client";
import { createHmac, timingSafeEqual } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildBulkRewardConversionSnapshot,
  CATEGORY_ORDER,
  POINTS_PER_USDT,
  type BulkPreviewAccount,
  type Category,
} from "@/lib/rewards/bulk-conversion";
import { GET as getFreshPreview } from "../preview/route";

type PreviewTokenPayload = {
  snapshotHash: string;
  expiresAt: number;
  createdById: string;
};

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET is not configured securely.");
  }
  return secret;
}

function verifyToken(token: string): PreviewTokenPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const [payload, signature] = parts;

    const expected = createHmac("sha256", getSigningSecret())
      .update(payload)
      .digest();

    const supplied = Buffer.from(signature, "base64url");

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as PreviewTokenPayload;

    if (
      typeof decoded.snapshotHash !== "string" ||
      typeof decoded.createdById !== "string" ||
      typeof decoded.expiresAt !== "number"
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

function getCategoryPoints(account: BulkPreviewAccount): Record<Category, number> {
  return {
    LEGACY: account.legacyPoints,
    BASE: account.basePoints,
    PAID_BONUS: account.paidBonusPoints,
  };
}

export async function POST(request: Request) {
  try {
    const admin = await getCurrentUser();

    if (
      !admin ||
      (admin.role !== UserRole.ADMIN &&
        admin.role !== UserRole.SUPER_ADMIN) ||
      admin.isDemo
    ) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON body." },
        { status: 400 },
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      !("confirm" in body) ||
      !("previewToken" in body) ||
      body.confirm !== true ||
      typeof body.previewToken !== "string"
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Explicit confirmation and a valid preview token are required.",
        },
        { status: 400 },
      );
    }

    const tokenPayload = verifyToken(body.previewToken);

    if (!tokenPayload) {
      return NextResponse.json(
        { success: false, error: "Invalid preview token." },
        { status: 400 },
      );
    }

    if (tokenPayload.expiresAt <= Date.now()) {
      return NextResponse.json(
        {
          success: false,
          error: "Preview token expired. Generate a fresh preview.",
        },
        { status: 409 },
      );
    }

    if (tokenPayload.createdById !== admin.id) {
      return NextResponse.json(
        {
          success: false,
          error: "Preview token belongs to another administrator.",
        },
        { status: 403 },
      );
    }

    // Obtain a fresh preview before opening the write transaction.
    const previewResponse = await getFreshPreview();

    if (!previewResponse.ok) {
      return NextResponse.json(
        {
          success: false,
          error: "Unable to validate a fresh conversion preview.",
        },
        { status: 409 },
      );
    }

    const preview = await previewResponse.json();

    if (
      !preview.success ||
      !preview.previewToken ||
      !Array.isArray(preview.accounts) ||
      !preview.reconciliation
    ) {
      return NextResponse.json(
        { success: false, error: "Fresh preview is incomplete." },
        { status: 409 },
      );
    }

    const freshToken = verifyToken(preview.previewToken);

    if (
      !freshToken ||
      freshToken.createdById !== admin.id ||
      freshToken.snapshotHash !== tokenPayload.snapshotHash
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Balances or account eligibility changed. Review a fresh preview.",
        },
        { status: 409 },
      );
    }

    if (
      !Array.isArray(preview.reconciliation.warnings) ||
      preview.reconciliation.warnings.length > 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Reconciliation warnings must be resolved before conversion.",
          warnings: preview.reconciliation.warnings ?? [],
        },
        { status: 409 },
      );
    }

    const accounts = preview.accounts as BulkPreviewAccount[];

    if (accounts.length === 0) {
      return NextResponse.json(
        { success: false, error: "No eligible accounts to convert." },
        { status: 400 },
      );
    }

    let totalPoints = 0;

    for (const account of accounts) {
      const values = [
        account.legacyPoints,
        account.basePoints,
        account.paidBonusPoints,
        account.totalPoints,
      ];

      if (
        values.some((value) => !Number.isSafeInteger(value) || value < 0) ||
        account.totalPoints <= 0 ||
        account.totalPoints !==
          account.legacyPoints +
            account.basePoints +
            account.paidBonusPoints
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Invalid account allocation in preview.",
          },
          { status: 409 },
        );
      }

      totalPoints += account.totalPoints;
    }

    if (
      totalPoints !== preview.totals.totalPoints ||
      accounts.length !== preview.totals.accountCount
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Preview totals do not match account allocations.",
        },
        { status: 409 },
      );
    }

    const totalUsdt = new Prisma.Decimal(totalPoints)
      .div(POINTS_PER_USDT)
      .toFixed(8);

    const result = await prisma.$transaction(
      async (tx) => {
        // Lock every non-demo account in deterministic order with ONE query.
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id"
          FROM "User"
          WHERE "isDemo" = false
          ORDER BY "id"
          FOR UPDATE
        `;

        // Verify the administrator is still authorized.
        const currentAdmin = await tx.user.findUnique({
          where: { id: admin.id },
          select: {
            id: true,
            role: true,
            isDemo: true,
          },
        });

        if (
          !currentAdmin ||
          currentAdmin.isDemo ||
          (currentAdmin.role !== UserRole.ADMIN &&
            currentAdmin.role !== UserRole.SUPER_ADMIN)
        ) {
          throw new Error("Administrator eligibility changed.");
        }

        // Rebuild the exact same preview calculation under transaction locks.
        const snapshot = await buildBulkRewardConversionSnapshot(tx);

        if (snapshot.snapshotHash !== tokenPayload.snapshotHash) {
          throw new Error(
            "Balances or account eligibility changed during execution.",
          );
        }

        if (snapshot.reconciliation.warnings.length > 0) {
          throw new Error(
            "Reconciliation warnings appeared during execution.",
          );
        }

        if (
          snapshot.totals.totalPoints !== totalPoints ||
          snapshot.accounts.length !== accounts.length ||
          snapshot.totals.totalUsdt !== totalUsdt
        ) {
          throw new Error("Snapshot totals changed during execution.");
        }

        const batch = await tx.rewardConversionBatch.create({
          data: {
            createdById: admin.id,
            status: "COMPLETED",
            totalPoints,
            totalUsdt: new Prisma.Decimal(totalUsdt),
            accountCount: accounts.length,
          },
        });

        // Prepare all conversion rows in memory.
        const conversionData: Prisma.RewardConversionCreateManyInput[] = [];

        for (const account of snapshot.accounts) {
          const categoryPoints = getCategoryPoints(account);

          for (const category of CATEGORY_ORDER) {
            const points = categoryPoints[category];
            if (points <= 0) continue;

            conversionData.push({
              userId: account.userId,
              points,
              pointsPerUsdt: POINTS_PER_USDT,
              usdtAmount: new Prisma.Decimal(points).div(POINTS_PER_USDT),
              status: "COMPLETED",
              category,
              batchId: batch.id,
            });
          }
        }

        if (conversionData.length === 0) {
          throw new Error("No conversion entries were generated.");
        }

        // PostgreSQL supports createManyAndReturn; retain IDs for linked ledgers.
        const createdConversions = await tx.rewardConversion.createManyAndReturn({
          data: conversionData,
          select: {
            id: true,
            userId: true,
            points: true,
            category: true,
          },
        });

        if (createdConversions.length !== conversionData.length) {
          throw new Error("Conversion record count mismatch.");
        }

        const rewardLedgerData: Prisma.RewardLedgerCreateManyInput[] = [];
        const usdtLedgerData: Prisma.UsdtLedgerCreateManyInput[] = [];

        for (const conversion of createdConversions) {
          if (!conversion.category) {
            throw new Error("A conversion category is missing.");
          }

          const amount = new Prisma.Decimal(conversion.points)
            .div(POINTS_PER_USDT);

          rewardLedgerData.push({
            userId: conversion.userId,
            points: -conversion.points,
            type: RewardLedgerType.POINTS_TO_USDT,
            description:
              `Bulk conversion batch ${batch.id}: ` +
              `${conversion.category} ${conversion.points} points converted to ` +
              `${amount.toFixed(8)} USDT.`,
            conversionId: conversion.id,
          });

          usdtLedgerData.push({
            userId: conversion.userId,
            amount,
            type: "CREDIT_CONVERSION",
            description:
              `Bulk Reward Wallet conversion batch ${batch.id}: ` +
              `${conversion.points} points converted to ${amount.toFixed(8)} USDT.`,
            conversionId: conversion.id,
          });
        }

        // Two bulk writes instead of hundreds of sequential insert operations.
        const rewardResult = await tx.rewardLedger.createMany({
          data: rewardLedgerData,
        });

        const usdtResult = await tx.usdtLedger.createMany({
          data: usdtLedgerData,
        });

        if (
          rewardResult.count !== createdConversions.length ||
          usdtResult.count !== createdConversions.length
        ) {
          throw new Error("Ledger record count mismatch.");
        }

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "BULK_REWARD_POINTS_TO_USDT",
            entityType: "RewardConversionBatch",
            entityId: batch.id,
            metadata: {
              totalPoints,
              totalUsdt,
              accountCount: accounts.length,
              conversionCount: createdConversions.length,
              pointsPerUsdt: POINTS_PER_USDT,
              categories: {
                LEGACY: snapshot.totals.legacyPoints,
                BASE: snapshot.totals.basePoints,
                PAID_BONUS: snapshot.totals.paidBonusPoints,
              },
              snapshotHash: tokenPayload.snapshotHash,
            },
          },
        });

        return {
          batchId: batch.id,
          totalPoints,
          totalUsdt,
          accountCount: accounts.length,
          conversionCount: createdConversions.length,
          rewardLedgerEntries: rewardResult.count,
          usdtLedgerEntries: usdtResult.count,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 30000,
        timeout: 120000,
      },
    );

    return NextResponse.json(
      {
        success: true,
        message: "Bulk Reward Wallet conversion completed successfully.",
        ...result,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Bulk Reward Wallet conversion failed:", error);

    const message = error instanceof Error ? error.message : "";

    if (
      message.includes("eligibility changed") ||
      message.includes("Balances or account") ||
      message.includes("Snapshot totals changed") ||
      message.includes("Reconciliation warnings") ||
      message.includes("No conversion entries") ||
      message.includes("record count mismatch") ||
      message.includes("category is missing")
    ) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 409 },
      );
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === "P2034" || error.code === "P2028")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Database transaction conflict or timeout. No retry was performed. Generate a fresh preview before trying again.",
          code: error.code,
        },
        { status: 409 },
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: "Bulk conversion failed. The transaction was rolled back.",
      },
      { status: 500 },
    );
  }
}
