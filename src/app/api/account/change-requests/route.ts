
import { connection, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  await connection();
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const requests = await prisma.profileChangeRequest.findMany({
      where: {
        userId: user.id,
      },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        section: true,
        status: true,
        bankAccountLast4: true,
        createdAt: true,
        reviewedAt: true,
        adminNote: true,
      },
    });

    return NextResponse.json(
      { requests },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Profile change request retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve change request status." },
      { status: 500 }
    );
  }
}
