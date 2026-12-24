import { connection, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { createHash, createHmac } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ROOT_USER_ID = "cmvg4l4o50000llokf68mavnx";
const MAX_NETWORK_LEVEL = 111;
const ACTIVATION_FEE_INR = 200;
const EXPECTED_MEMBER_COUNT = 1650;
const EXPECTED_TOTAL_INR = 330000;

type CohortRow = { userId: string; networkLevel: number };

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  return secret;
}

function signPreview(adminId: string, snapshotHash: string, expiresAt: number): string {
  const payload = `${adminId}.${snapshotHash}.${expiresAt}`;
  const signature = createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
  return Buffer.from(JSON.stringify({ adminId, snapshotHash, expiresAt, signature })).toString("base64url");
}

export async function GET() {
  await connection();
  try {
    const admin = await getCurrentUser();
    if (!admin || admin.role !== UserRole.SUPER_ADMIN || admin.isDemo) {
      return NextResponse.json({ error: "FORBIDDEN", message: "Only a non-demo Super Admin can preview this batch." }, { status: 403 });
    }

    const root = await prisma.user.findUnique({
      where: { id: ROOT_USER_ID },
      select: { id: true, role: true, isDemo: true },
    });
    if (!root || root.role !== UserRole.SUPER_ADMIN || root.isDemo) {
      return NextResponse.json({ error: "ROOT_VALIDATION_FAILED", message: "The configured network root could not be verified." }, { status: 409 });
    }

    const rows = await prisma.$queryRaw<CohortRow[]>`
      WITH RECURSIVE downline AS (
        SELECT child.id AS placement_id, child."userId" AS "userId",
          1::int AS network_level, ARRAY[child.id]::text[] AS visited
        FROM "BinaryPlacement" root_placement
        JOIN "BinaryPlacement" child ON child."parentId" = root_placement.id
        WHERE root_placement."userId" = ${ROOT_USER_ID}
        UNION ALL
        SELECT child.id AS placement_id, child."userId" AS "userId",
          parent.network_level + 1 AS network_level, parent.visited || child.id AS visited
        FROM "BinaryPlacement" child
        JOIN downline parent ON child."parentId" = parent.placement_id
        WHERE parent.network_level < ${MAX_NETWORK_LEVEL}
          AND NOT (child.id = ANY(parent.visited))
      )
      SELECT downline."userId" AS "userId", downline.network_level AS "networkLevel"
      FROM downline
      JOIN "User" member ON member.id = downline."userId"
      WHERE member.role = 'LEARNER'
        AND member."isDemo" = false
        AND NOT EXISTS (SELECT 1 FROM "CreditActivation" activation WHERE activation."userId" = member.id)
        AND NOT EXISTS (
          SELECT 1 FROM "Payment" payment
          WHERE payment."userId" = member.id
            AND payment.status = 'CONFIRMED'
            AND payment.purpose = 'LIFETIME_MEMBERSHIP'
        )
        AND NOT EXISTS (
          SELECT 1 FROM "Entitlement" entitlement
          WHERE entitlement."userId" = member.id AND entitlement."revokedAt" IS NULL
        )
      ORDER BY downline.network_level ASC, downline."userId" ASC
    `;

    const memberCount = rows.length;
    const totalDebitInr = memberCount * ACTIVATION_FEE_INR;
    const levels = rows.map((row) => Number(row.networkLevel));
    const minLevel = levels.length ? Math.min(...levels) : null;
    const maxLevel = levels.length ? Math.max(...levels) : null;
    const snapshotHash = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
    const exactMatch = memberCount === EXPECTED_MEMBER_COUNT &&
      totalDebitInr === EXPECTED_TOTAL_INR && minLevel !== null &&
      minLevel >= 1 && maxLevel !== null && maxLevel <= MAX_NETWORK_LEVEL;

    const expiresAt = Date.now() + 10 * 60 * 1000;
    const previewToken = exactMatch ? signPreview(admin.id, snapshotHash, expiresAt) : null;

    return NextResponse.json({
      success: true, dryRun: true, databaseWrites: false, eligible: exactMatch,
      expected: { memberCount: EXPECTED_MEMBER_COUNT, activationFeeInr: ACTIVATION_FEE_INR,
        totalDebitInr: EXPECTED_TOTAL_INR, networkLevels: `1-${MAX_NETWORK_LEVEL}` },
      actual: { memberCount, activationFeeInr: ACTIVATION_FEE_INR, totalDebitInr,
        minNetworkLevel: minLevel, maxNetworkLevel: maxLevel },
      excluded: { rootUser: true, demoMembers: true, nonLearnerRoles: true,
        existingCreditActivations: true, confirmedLifetimeMembershipPayments: true,
        activeEntitlements: true, levelsAbove111: true },
      snapshotHash, previewToken,
      expiresAt: previewToken ? new Date(expiresAt).toISOString() : null,
      message: exactMatch
        ? "Preview matches the approved 1,650-member cohort. No database records were changed."
        : "Preview does not match the approved cohort. No activation or debit is permitted.",
    });
  } catch (error) {
    console.error("Credit activation preview failed:", error);
    return NextResponse.json({ error: "PREVIEW_FAILED", message: "Unable to generate the Credit Activation preview." }, { status: 500 });
  }
}
