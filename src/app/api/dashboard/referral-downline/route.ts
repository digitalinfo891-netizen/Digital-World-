
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const MAX_LEVELS = 111;
const PARENT_BATCH_SIZE = 1000;

export async function GET() {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    let frontier = [currentUser.id];
    const visited = new Set<string>(frontier);
    const levels: { level: number; count: number }[] = [];

    for (
      let level = 1;
     level <= MAX_LEVELS;
      level++
    ) {
      const nextFrontier: string[] = [];

      for (
        let start = 0;
        start < frontier.length;
        start += PARENT_BATCH_SIZE
      ) {
        const parentIds = frontier.slice(
          start,
          start + PARENT_BATCH_SIZE,
        );

        const children = await prisma.user.findMany({
          where: {
            referredById: { in: parentIds },
          },
          select: { id: true },
        });

        for (const child of children) {
          if (!visited.has(child.id)) {
            visited.add(child.id);
            nextFrontier.push(child.id);
          }
        }
      }

      levels.push({
        level,
        count: nextFrontier.length,
      });

      frontier = nextFrontier;
    }

    return NextResponse.json(
      {
        maxLevels: MAX_LEVELS,
        totalMembers: levels.reduce(
          (total, item) => total + item.count,
          0,
        ),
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
      { error: "Unable to load your referral network." },
      { status: 500 },
    );
  }
}
