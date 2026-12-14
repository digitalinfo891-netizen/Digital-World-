
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Please sign in to view member details." },
        { status: 401 },
      );
    }

    const { id } = await context.params;

    if (!id || id === currentUser.id) {
      return NextResponse.json(
        { error: "Invalid binary network member." },
        { status: 400 },
      );
    }

    const root = await prisma.binaryPlacement.findUnique({
      where: { userId: currentUser.id },
      select: {
        id: true,
        depth: true,
      },
    });

    if (!root) {
      return NextResponse.json(
        { error: "Your binary placement is not available." },
        { status: 404 },
      );
    }

    let frontier = [root.id];
    const visited = new Set<string>([root.id]);

    let target: {
      id: string;
      parentId: string | null;
      position: "LEFT" | "RIGHT" | null;
      depth: number;
      createdAt: Date;
      user: {
        id: string;
        name: string;
        email: string | null;
        referralCode: string | null;
        isActive: boolean;
        createdAt: Date;
        referredById: string | null;
      };
    } | null = null;

    const canViewAllLevels =
      currentUser.role === "ADMIN" || currentUser.role === "SUPER_ADMIN";

    for (
      let level = 1;
      frontier.length > 0 && (canViewAllLevels || level <= 111);
      level++
    ) {
      const placements = await prisma.binaryPlacement.findMany({
        where: {
          parentId: { in: frontier },
        },
        select: {
          id: true,
          parentId: true,
          position: true,
          depth: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              referralCode: true,
              isActive: true,
              createdAt: true,
              referredById: true,
            },
          },
        },
        orderBy: [
          { parentId: "asc" },
          { position: "asc" },
        ],
      });

      const nextFrontier: string[] = [];

      for (const placement of placements) {
        if (visited.has(placement.id)) continue;

        visited.add(placement.id);
        nextFrontier.push(placement.id);

        if (placement.user.id === id) {
          target = placement;
          break;
        }
      }

      if (target) break;

      frontier = nextFrontier;
    }

    if (!target) {
      return NextResponse.json(
        {
          error:
            "Member not found in your binary placement network up to the permitted level.",
        },
        { status: 404 },
      );
    }

    const [parent, directReferrals] = await Promise.all([
      target.parentId
        ? prisma.binaryPlacement.findUnique({
            where: { id: target.parentId },
            select: {
              user: {
                select: { name: true },
              },
            },
          })
        : Promise.resolve(null),

      prisma.user.count({
        where: { referredById: target.user.id },
      }),
    ]);

    const binaryLevel = target.depth - root.depth;

    return NextResponse.json({
      member: {
        id: target.user.id,
        name: target.user.name,
        email: target.user.email,
        referralCode: target.user.referralCode,
        isActive: target.user.isActive,
        createdAt: target.user.createdAt.toISOString(),
        level: binaryLevel,
        position: target.position,
        binaryParentName: parent?.user.name ?? null,
        sponsorName: null,
        directReferrals,
      },
    });
  } catch (error) {
    console.error("Binary member details API error:", error);

    return NextResponse.json(
      {
        error: "Unable to load binary member details. Please try again.",
      },
      { status: 500 },
    );
  }
}
