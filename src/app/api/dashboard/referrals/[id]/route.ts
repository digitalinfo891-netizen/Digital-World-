
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ id: string }>;
};

const MAX_LEVELS = 111;
const PARENT_BATCH_SIZE = 1000;

export async function GET(
  _request: Request,
  context: RouteContext,
) {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Please sign in to view referral details." },
        { status: 401 },
      );
    }

    const { id } = await context.params;

    if (!id || id === currentUser.id) {
      return NextResponse.json(
        { error: "Invalid referral member." },
        { status: 400 },
      );
    }

    let frontier = [currentUser.id];
    const visited = new Set<string>(frontier);

    let member: {
      id: string;
      name: string;
      email: string | null;
      referralCode: string | null;
      isActive: boolean;
      createdAt: Date;
      referredById: string | null;
    } | null = null;

    let memberLevel = 0;

    for (
      let level = 1;
      level <= MAX_LEVELS && frontier.length > 0;
      level++
    ) {
      let targetFound = false;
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
          select: {
            id: true,
            name: true,
            email: true,
            referralCode: true,
            isActive: true,
            createdAt: true,
            referredById: true,
          },
        });

        const target = children.find((child) => child.id === id);

        if (target) {
          member = target;
          memberLevel = level;
          targetFound = true;
          break;
        }

        for (const child of children) {
          if (!visited.has(child.id)) {
            visited.add(child.id);
            nextFrontier.push(child.id);
          }
        }
      }

      if (targetFound) break;

      frontier = nextFrontier;
    }

    if (!member) {
      return NextResponse.json(
        {
          error: "Member not found in your 111-level referral network.",
        },
        { status: 404 },
      );
    }

    const [sponsor, directReferrals] = await Promise.all([
      member.referredById
        ? prisma.user.findUnique({
            where: { id: member.referredById },
            select: { name: true },
          })
        : Promise.resolve(null),

      prisma.user.count({
        where: { referredById: member.id },
      }),
    ]);

    return NextResponse.json(
      {
        member: {
          id: member.id,
          name: member.name,
          email: member.email,
          referralCode: member.referralCode,
          isActive: member.isActive,
          createdAt: member.createdAt.toISOString(),
          level: memberLevel,
          sponsorName: sponsor?.name ?? null,
          directReferrals,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Referral member details API error:", error);

    return NextResponse.json(
      { error: "Unable to load member details. Please try again." },
      { status: 500 },
    );
  }
}
