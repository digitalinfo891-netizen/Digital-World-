import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Messaging is not available for demo accounts." },
        { status: 403 }
      );
    }

    const now = new Date();
    const updateBefore = new Date(now.getTime() - 60 * 1000);

    await prisma.user.updateMany({
      where: {
        id: user.id,
        OR: [
          { lastSeenAt: null },
          { lastSeenAt: { lt: updateBefore } },
        ],
      },
      data: {
        lastSeenAt: now,
      },
    });

    return NextResponse.json(
      {
        success: true,
        lastSeenAt: now,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Messaging presence update failed:", error);

    return NextResponse.json(
      { error: "Unable to update online status." },
      { status: 500 }
    );
  }
}