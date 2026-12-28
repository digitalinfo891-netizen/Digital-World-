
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

    const rootPlacement = await prisma.binaryPlacement.findUnique({
      where: { userId: currentUser.id },
      select: { id: true },
    });

    const levels: { level: number; count: number }[] = [];
    const visited = new Set<string>();
    let frontier = rootPlacement ? [rootPlacement.id] : [];

    if (rootPlacement) {
      visited.add(rootPlacement.id);
    }

    for (let level = 1; level <= MAX_LEVELS; level++) {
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

        const children = await prisma.binaryPlacement.findMany({
          where: {
            parentId: { in: parentIds },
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

      if (frontier.length === 0) {
        for (let remaining = level + 1; remaining <= MAX_LEVELS; remaining++) {
          levels.push({ level: remaining, count: 0 });
        }
        break;
      }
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
    console.error("Binary downline summary API error:", error);

    return NextResponse.json(
      { error: "Unable to load binary network." },
      { status: 500 },
    );
  }
}
