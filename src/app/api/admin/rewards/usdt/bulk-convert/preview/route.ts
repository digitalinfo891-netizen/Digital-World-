
import { connection, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { createHmac } from "node:crypto";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildBulkRewardConversionSnapshot } from "@/lib/rewards/bulk-conversion";

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET is not configured securely.");
  }

  return secret;
}

function signPreview(payload: string): string {
  return createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
}

export async function GET() {
  await connection();
  try {
    // 1. Authenticate administrator
    const admin = await getCurrentUser();

    if (
      !admin ||
      (admin.role !== UserRole.ADMIN &&
        admin.role !== UserRole.SUPER_ADMIN) ||
      admin.isDemo
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Admin access required.",
        },
        { status: 403 },
      );
    }

    // 2. Build the complete read-only snapshot
    const snapshot = await buildBulkRewardConversionSnapshot(prisma);

    // 3. Handle the empty-account case
    if (
      snapshot.accounts.length === 0 &&
      snapshot.reconciliation.consideredAccounts === 0
    ) {
      return NextResponse.json({
        success: true,
        generatedAt: new Date().toISOString(),
        conversionRate: "Standard USDT conversion rate",
        accounts: [],
        totals: {
          accountCount: 0,
          legacyPoints: 0,
          basePoints: 0,
          paidBonusPoints: 0,
          totalPoints: 0,
          totalUsdt: "0.00000000",
        },
        reconciliation: snapshot.reconciliation,
        previewToken: null,
      });
    }

    // 4. Generate a preview token valid for 10 minutes
    const expiresAt = Date.now() + 10 * 60 * 1000;

    const tokenPayload = Buffer.from(
      JSON.stringify({
        snapshotHash: snapshot.snapshotHash,
        expiresAt,
        createdById: admin.id,
      }),
    ).toString("base64url");

    const previewToken =
      `${tokenPayload}.${signPreview(tokenPayload)}`;

    // 5. Return preview without modifying any wallet or ledger
    return NextResponse.json({
      success: true,
      generatedAt: new Date().toISOString(),
      expiresAt: new Date(expiresAt).toISOString(),

      conversionRate: "Standard USDT conversion rate",

      conversionPriority: [
        "LEGACY",
        "BASE",
        "PAID_BONUS",
      ],

      pendingReservationPriority: [
        "PAID_BONUS",
        "BASE",
        "LEGACY",
      ],

      historicalUncategorizedConversionRule:
        "Deducted from LEGACY, then BASE, then PAID_BONUS.",

      accounts: snapshot.accounts,
      totals: snapshot.totals,
      reconciliation: snapshot.reconciliation,

      previewToken,
    });
  } catch (error) {
    console.error("Bulk conversion preview failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to generate the bulk conversion preview.",
      },
      { status: 500 },
    );
  }
}
