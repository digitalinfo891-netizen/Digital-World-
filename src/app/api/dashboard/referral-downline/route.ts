import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const MAX_LEVELS = 111;

export async function GET() {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    const referralCounts = await prisma.$queryRaw<
      { level: number; count: bigint }[]
    >`
      WITH RECURSIVE referral_tree AS (
        SELECT
          u.id,
          1 AS level
        FROM "User" u
        WHERE u."referredById" = ${currentUser.id}
          AND u."isDemo" = false

        UNION ALL

        SELECT
          child.id,
          parent.level + 1 AS level
        FROM "User" child
        INNER JOIN referral_tree parent
          ON child."referredById" = parent.id
        WHERE child."isDemo" = false
          AND parent.level < ${MAX_LEVELS}
      )
      SELECT
        level,
        COUNT(*)::bigint AS count
      FROM referral_tree
      GROUP BY level
      ORDER BY level
    `;

    const countByLevel = new Map(
      referralCounts.map((item) => [
        item.level,
        Number(item.count),
      ]),
    );

    const levels = Array.from(
      { length: MAX_LEVELS },
      (_, index) => ({
        level: index + 1,
        count: countByLevel.get(index + 1) ?? 0,
      }),
    );

    const totalMembers = levels.reduce(
      (total, item) => total + item.count,
      0,
    );

    return NextResponse.json(
      {
        maxLevels: MAX_LEVELS,
        totalMembers,
        levels,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Referral downline summary API error:", error);

    return NextResponse.json(
      { error: "Unable to load referral network." },
      { status: 500 },
    );
  }
}