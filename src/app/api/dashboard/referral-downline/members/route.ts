
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const MAX_LEVELS = 111;
const PAGE_SIZE = 50;

export async function GET(request: NextRequest) {
  try {
    const currentUser = await getCurrentUser();

    if (!currentUser) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const level = Number(searchParams.get("level"));
    const page = Number(searchParams.get("page") || "1");

    if (
      !Number.isInteger(level) ||
      level < 1 ||
      level > MAX_LEVELS
    ) {
      return NextResponse.json(
        { error: "Invalid referral level." },
        { status: 400 },
      );
    }

    if (!Number.isInteger(page) || page < 1) {
      return NextResponse.json(
        { error: "Invalid page number." },
        { status: 400 },
      );
    }

    // Build the referral hierarchy from the authenticated user.
    let frontier = [currentUser.id];
    const visited = new Set<string>(frontier);

    for (let currentLevel = 1; currentLevel <= level; currentLevel++) {
      const nextFrontier: string[] = [];

      for (let start = 0; start < frontier.length; start += 1000) {
        const parentIds = frontier.slice(start, start + 1000);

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

      frontier = nextFrontier;

      if (frontier.length === 0) {
        break;
      }
    }

    const total = frontier.length;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    const skip = (page - 1) * PAGE_SIZE;

    const members =
      total > 0 && skip < total
        ? await prisma.user.findMany({
            where: {
              id: { in: frontier },
            },
            select: {
              id: true,
              name: true,
              createdAt: true,
            },
            orderBy: [
              { createdAt: "desc" },
              { id: "asc" },
            ],
            skip,
            take: PAGE_SIZE,
          })
        : [];

    return NextResponse.json(
      {
        level,
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages,
        members: members.map((member) => ({
          ...member,
          createdAt: member.createdAt.toISOString(),
          level,
        })),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Referral downline members API error:", error);

    return NextResponse.json(
      { error: "Unable to load referral members." },
      { status: 500 },
    );
  }
}
