
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const MAX_LEVELS = 111;
const PAGE_SIZE = 50;
const PARENT_BATCH_SIZE = 1000;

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

    if (!Number.isInteger(level) || level < 1 || level > MAX_LEVELS) {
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

    let frontier = [currentUser.id];

    for (let currentLevel = 1; currentLevel <= level; currentLevel++) {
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
            isDemo: false,
          },
          select: { id: true },
        });

        nextFrontier.push(...children.map((user) => user.id));
      }

      frontier = nextFrontier;

      if (frontier.length === 0) break;
    }

    const total = frontier.length;
    const totalPages = Math.ceil(total / PAGE_SIZE);
    const skip = (page - 1) * PAGE_SIZE;

    const members =
      total > 0 && skip < total
        ? await prisma.user.findMany({
            where: {
              id: { in: frontier },
              isDemo: false,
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
        members: members.map((user) => ({
          id: user.id,
          name: user.name,
          createdAt: user.createdAt.toISOString(),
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
