
import { connection, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const searchSchema = z.object({
  q: z.string().trim().min(2).max(50),
});

export async function GET(request: NextRequest) {
  await connection();
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Messaging is unavailable for demo accounts." },
        { status: 403 },
      );
    }

    const parsed = searchSchema.safeParse({
      q: request.nextUrl.searchParams.get("q") ?? "",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter at least 2 characters to search." },
        { status: 400 },
      );
    }

    const members = await prisma.user.findMany({
      where: {
        id: { not: user.id },
        isActive: true,
        isDemo: false,
        OR: [
          {
            name: {
              contains: parsed.data.q,
              mode: "insensitive",
            },
          },
          {
            username: {
              contains: parsed.data.q,
              mode: "insensitive",
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        username: true,
      },
      orderBy: { name: "asc" },
      take: 20,
    });

    return NextResponse.json(
      { members },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("GET message members error:", error);

    return NextResponse.json(
      { error: "Unable to search members." },
      { status: 500 },
    );
  }
}
