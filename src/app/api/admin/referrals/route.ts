
import { connection, NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const PAGE_SIZE = 25;

type ReferralStatus = "PENDING" | "REWARDED" | "REVIEW_NEEDED";

type ReferralRow = {
  learnerId: string;
  learnerName: string;
  learnerEmail: string | null;
  learnerPhone: string | null;
  learnerCreatedAt: Date;
  learnerIsDemo: boolean;
  learnerDemoBatchId: string | null;

  referrerId: string;
  referrerName: string;
  referrerEmail: string | null;
  referrerCode: string | null;
  referrerIsDemo: boolean;
  referrerDemoBatchId: string | null;

  referralLevel: number;
  confirmedPaymentAt: Date | null;

  basePoints: number;
  paidBonusPoints: number;
  legacyPoints: number;
  totalRewardPoints: number;
  rewardCount: number;
  firstRewardAt: Date | null;
  lastRewardAt: Date | null;

  status: ReferralStatus;
};

type CountRow = {
  total: number;
  pending: number;
  rewarded: number;
  reviewNeeded: number;
};

export async function GET(request: NextRequest) {
  await connection();
  try {
    const currentUser = await getCurrentUser();

    if (
      !currentUser ||
      (currentUser.role !== UserRole.ADMIN &&
        currentUser.role !== UserRole.SUPER_ADMIN)
    ) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 }
      );
    }

    const params = request.nextUrl.searchParams;
    const search = (params.get("search") || "").trim().slice(0, 120);

    const requestedStatus = (params.get("status") || "ALL").toUpperCase();

    const allowedStatuses = [
      "ALL",
      "PENDING",
      "REWARDED",
      "REVIEW_NEEDED",
    ];

    const status = allowedStatuses.includes(requestedStatus)
      ? requestedStatus
      : "ALL";

    const requestedPage = Number.parseInt(
      params.get("page") || "1",
      10
    );

    const page =
      Number.isFinite(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;

    const offset = (page - 1) * PAGE_SIZE;

    const referrals = await prisma.$queryRaw<ReferralRow[]>`
      WITH referral_relationships AS (
        SELECT
          learner."id" AS "learnerId",
          referrer."id" AS "referrerId",
          1::int AS "referralLevel"
        FROM "User" learner
        INNER JOIN "User" referrer
          ON referrer."id" = learner."referredById"

        UNION

        SELECT
          ledger."referredUserId" AS "learnerId",
          ledger."userId" AS "referrerId",
          COALESCE(ledger."referralLevel", 1)::int AS "referralLevel"
        FROM "RewardLedger" ledger
        WHERE ledger."type" = 'REFERRAL_BONUS'
          AND ledger."referredUserId" IS NOT NULL
      ),

      reward_totals AS (
        SELECT
          ledger."userId" AS "referrerId",
          ledger."referredUserId" AS "learnerId",
          COALESCE(ledger."referralLevel", 1)::int AS "referralLevel",

          COALESCE(
            SUM(ledger."points") FILTER (
              WHERE ledger."referralComponent" = 'BASE'
            ),
            0
          )::int AS "basePoints",

          COALESCE(
            SUM(ledger."points") FILTER (
              WHERE ledger."referralComponent" = 'PAID_BONUS'
            ),
            0
          )::int AS "paidBonusPoints",

          COALESCE(
            SUM(ledger."points") FILTER (
              WHERE ledger."referralComponent" IS NULL
            ),
            0
          )::int AS "legacyPoints",

          COALESCE(SUM(ledger."points"), 0)::int AS "totalRewardPoints",

          COUNT(*)::int AS "rewardCount",
          MIN(ledger."createdAt") AS "firstRewardAt",
          MAX(ledger."createdAt") AS "lastRewardAt"

        FROM "RewardLedger" ledger
        WHERE ledger."type" = 'REFERRAL_BONUS'
          AND ledger."referredUserId" IS NOT NULL

        GROUP BY
          ledger."userId",
          ledger."referredUserId",
          COALESCE(ledger."referralLevel", 1)
      ),

      referral_base AS (
        SELECT
          learner."id" AS "learnerId",
          learner."name" AS "learnerName",
          learner."email" AS "learnerEmail",
          learner."phoneE164" AS "learnerPhone",
          learner."createdAt" AS "learnerCreatedAt",
          learner."isDemo" AS "learnerIsDemo",
          learner."demoBatchId" AS "learnerDemoBatchId",

          referrer."id" AS "referrerId",
          referrer."name" AS "referrerName",
          referrer."email" AS "referrerEmail",
          referrer."referralCode" AS "referrerCode",
          referrer."isDemo" AS "referrerIsDemo",
          referrer."demoBatchId" AS "referrerDemoBatchId",

          relationships."referralLevel",

          (
            SELECT MIN(payment."createdAt")
            FROM "Payment" payment
            WHERE payment."userId" = learner."id"
              AND payment."status" = 'CONFIRMED'
              AND payment."purpose" = 'LIFETIME_MEMBERSHIP'
          ) AS "confirmedPaymentAt",

          COALESCE(rewards."basePoints", 0)::int AS "basePoints",
          COALESCE(rewards."paidBonusPoints", 0)::int AS "paidBonusPoints",
          COALESCE(rewards."legacyPoints", 0)::int AS "legacyPoints",
          COALESCE(rewards."totalRewardPoints", 0)::int AS "totalRewardPoints",
          COALESCE(rewards."rewardCount", 0)::int AS "rewardCount",

          rewards."firstRewardAt",
          rewards."lastRewardAt"

        FROM referral_relationships relationships

        INNER JOIN "User" learner
          ON learner."id" = relationships."learnerId"

        INNER JOIN "User" referrer
          ON referrer."id" = relationships."referrerId"

        LEFT JOIN reward_totals rewards
          ON rewards."learnerId" = relationships."learnerId"
          AND rewards."referrerId" = relationships."referrerId"
          AND rewards."referralLevel" = relationships."referralLevel"
      ),

      classified AS (
        SELECT *,
          CASE
            WHEN "totalRewardPoints" > 0 THEN 'REWARDED'
            WHEN "confirmedPaymentAt" IS NULL THEN 'PENDING'
            ELSE 'REVIEW_NEEDED'
          END AS "status"
        FROM referral_base
      )

      SELECT *
      FROM classified

      WHERE
        (${status} = 'ALL' OR "status" = ${status})

        AND (
          ${search} = ''
          OR "learnerName" ILIKE '%' || ${search} || '%'
          OR COALESCE("learnerEmail", '') ILIKE '%' || ${search} || '%'
          OR COALESCE("learnerPhone", '') ILIKE '%' || ${search} || '%'
          OR "referrerName" ILIKE '%' || ${search} || '%'
          OR COALESCE("referrerEmail", '') ILIKE '%' || ${search} || '%'
          OR COALESCE("referrerCode", '') ILIKE '%' || ${search} || '%'
        )

      ORDER BY "learnerCreatedAt" DESC, "referralLevel" ASC

      LIMIT ${PAGE_SIZE}
      OFFSET ${offset}
    `;

    const countRows = await prisma.$queryRaw<CountRow[]>`
      WITH referral_relationships AS (
        SELECT
          learner."id" AS "learnerId",
          referrer."id" AS "referrerId",
          1::int AS "referralLevel"
        FROM "User" learner
        INNER JOIN "User" referrer
          ON referrer."id" = learner."referredById"

        UNION

        SELECT
          ledger."referredUserId" AS "learnerId",
          ledger."userId" AS "referrerId",
          COALESCE(ledger."referralLevel", 1)::int AS "referralLevel"
        FROM "RewardLedger" ledger
        WHERE ledger."type" = 'REFERRAL_BONUS'
          AND ledger."referredUserId" IS NOT NULL
      ),

      reward_totals AS (
        SELECT
          ledger."userId" AS "referrerId",
          ledger."referredUserId" AS "learnerId",
          COALESCE(ledger."referralLevel", 1)::int AS "referralLevel",
          COALESCE(SUM(ledger."points"), 0)::int AS "totalRewardPoints"
        FROM "RewardLedger" ledger
        WHERE ledger."type" = 'REFERRAL_BONUS'
          AND ledger."referredUserId" IS NOT NULL
        GROUP BY
          ledger."userId",
          ledger."referredUserId",
          COALESCE(ledger."referralLevel", 1)
      ),

      referral_base AS (
        SELECT
          learner."id" AS "learnerId",
          learner."name" AS "learnerName",
          learner."email" AS "learnerEmail",
          learner."phoneE164" AS "learnerPhone",
          referrer."name" AS "referrerName",
          referrer."email" AS "referrerEmail",
          referrer."referralCode" AS "referrerCode",

          (
            SELECT MIN(payment."createdAt")
            FROM "Payment" payment
            WHERE payment."userId" = learner."id"
              AND payment."status" = 'CONFIRMED'
              AND payment."purpose" = 'LIFETIME_MEMBERSHIP'
          ) AS "confirmedPaymentAt",

          COALESCE(rewards."totalRewardPoints", 0)::int AS "totalRewardPoints"

        FROM referral_relationships relationships

        INNER JOIN "User" learner
          ON learner."id" = relationships."learnerId"

        INNER JOIN "User" referrer
          ON referrer."id" = relationships."referrerId"

        LEFT JOIN reward_totals rewards
          ON rewards."learnerId" = relationships."learnerId"
          AND rewards."referrerId" = relationships."referrerId"
          AND rewards."referralLevel" = relationships."referralLevel"
      ),

      classified AS (
        SELECT *,
          CASE
            WHEN "totalRewardPoints" > 0 THEN 'REWARDED'
            WHEN "confirmedPaymentAt" IS NULL THEN 'PENDING'
            ELSE 'REVIEW_NEEDED'
          END AS "status"
        FROM referral_base
      )

      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (
          WHERE "status" = 'PENDING'
        )::int AS pending,
        COUNT(*) FILTER (
          WHERE "status" = 'REWARDED'
        )::int AS rewarded,
        COUNT(*) FILTER (
          WHERE "status" = 'REVIEW_NEEDED'
        )::int AS "reviewNeeded"

      FROM classified

      WHERE
        ${search} = ''
        OR "learnerName" ILIKE '%' || ${search} || '%'
        OR COALESCE("learnerEmail", '') ILIKE '%' || ${search} || '%'
        OR COALESCE("learnerPhone", '') ILIKE '%' || ${search} || '%'
        OR "referrerName" ILIKE '%' || ${search} || '%'
        OR COALESCE("referrerEmail", '') ILIKE '%' || ${search} || '%'
        OR COALESCE("referrerCode", '') ILIKE '%' || ${search} || '%'
    `;

    const paidBonusLevelRows = await prisma.$queryRaw<{referralLevel:number;rewardCount:number;referrerCount:number;paidBonusPoints:number}[]>`SELECT levels.level::int AS "referralLevel", COUNT(ledger."userId")::int AS "rewardCount", COUNT(DISTINCT ledger."userId")::int AS "referrerCount", COALESCE(SUM(ledger."points"),0)::int AS "paidBonusPoints" FROM generate_series(1,15) AS levels(level) LEFT JOIN "RewardLedger" ledger ON ledger."referralLevel"=levels.level AND ledger."type"='REFERRAL_BONUS' AND ledger."referralComponent"='PAID_BONUS' GROUP BY levels.level ORDER BY levels.level ASC`; const paidBonusLevels=paidBonusLevelRows.map(row=>({level:row.referralLevel,rewardCount:row.rewardCount,referrerCount:row.referrerCount,paidBonusUsdt:Number((row.paidBonusPoints/100).toFixed(2))})); const paidBonusTotalUsdt=Number(paidBonusLevels.reduce((sum,row)=>sum+row.paidBonusUsdt,0).toFixed(2));
    const total = countRows[0]?.total ?? 0;

    return NextResponse.json({
      paidBonusSummary: { levels: paidBonusLevels, totalUsdt: paidBonusTotalUsdt },
      referrals,
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.ceil(total / PAGE_SIZE),
      },
      counts: {
        total,
        pending: countRows[0]?.pending ?? 0,
        rewarded: countRows[0]?.rewarded ?? 0,
        reviewNeeded: countRows[0]?.reviewNeeded ?? 0,
      },
    });
  } catch (error) {
    console.error("Admin referrals GET error:", error);

    return NextResponse.json(
      { error: "Unable to load referrals." },
      { status: 500 }
    );
  }
}
