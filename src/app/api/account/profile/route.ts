
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProfileChangeSection } from "@prisma/client";
import { createProfileChangeRequest } from "@/lib/profile-change-requests";

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().min(2).max(16),
});

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    const profile = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        name: true,
        email: true,
        countryCode: true,
        phoneE164: true,
        postalCode: true,
        referralCode: true,
        role: true,
        createdAt: true,
        emailVerified: true,
      },
    });

    return NextResponse.json({ profile });
  } catch (error) {
    console.error("Account profile retrieval failed:", error);
    return NextResponse.json(
      { error: "Unable to retrieve account profile." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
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
        { error: "Demo accounts cannot submit profile changes." },
        { status: 403 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const parsed = profileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Invalid profile details.",
        },
        { status: 400 }
      );
    }

    const changeRequest = await createProfileChangeRequest({
      userId: user.id,
      section: ProfileChangeSection.PROFILE,
      payload: {
        name: parsed.data.name,
        postalCode: parsed.data.postalCode.toUpperCase(),
      },
    });

    return NextResponse.json(
      {
        message: "Profile change submitted for admin approval.",
        request: changeRequest,
      },
      { status: 202 }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "PENDING_REQUEST_EXISTS"
    ) {
      return NextResponse.json(
        {
          error:
            "You already have a pending profile change request.",
        },
        { status: 409 }
      );
    }

    console.error("Profile change submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit profile change request." },
      { status: 500 }
    );
  }
}
