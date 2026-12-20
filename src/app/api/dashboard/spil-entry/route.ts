import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });

    const account = await prisma.user.findUnique({ where: { id: user.id }, select: { demoConvertedAt: true } });
    const eligibilityFilter = account?.demoConvertedAt ? { createdAt: { gte: account.demoConvertedAt } } : {};

    const where = {
      userId: user.id,
      type: "MILESTONE_SPILL_ENTRY",
      milestoneRewardId: { not: null },
      ...eligibilityFilter,
    };

    const [aggregate, entries] = await Promise.all([
      prisma.usdtLedger.aggregate({ where, _sum: { amount: true } }),
      prisma.usdtLedger.findMany({
        where, orderBy: { createdAt: "desc" }, take: 100,
        select: {
          id: true, amount: true, description: true, createdAt: true,
          milestoneReward: { select: { milestone: true, component: true } },
        },
      }),
    ]);

    return NextResponse.json({
      balance: aggregate._sum.amount?.toString() ?? "0",
      transactions: entries.map((entry) => ({
        id: entry.id, amount: entry.amount.toString(),
        description: entry.description, createdAt: entry.createdAt.toISOString(),
        milestone: entry.milestoneReward?.milestone ?? "MILESTONE",
        component: entry.milestoneReward?.component ?? "SPILL_ENTRY",
      })),
    });
  } catch (error) {
    console.error("Spill Entry API error:", error);
    return NextResponse.json({ error: "Unable to load Spill Entry wallet." }, { status: 500 });
  }
}