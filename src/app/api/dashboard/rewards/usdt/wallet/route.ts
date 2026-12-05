
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ProfileChangeSection } from "@prisma/client";
import { createProfileChangeRequest } from "@/lib/profile-change-requests";

const walletSchema = z.object({
  address: z
    .string()
    .trim()
    .regex(
      /^0x[a-fA-F0-9]{40}$/,
      "Enter a valid BEP20 wallet address."
    ),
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

    const wallet = await prisma.usdtWallet.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        network: true,
        address: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      wallet,
      network: "BEP20",
    });
  } catch (error) {
    console.error("USDT wallet retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve your USDT wallet." },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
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
        { error: "Demo accounts cannot submit wallet change requests." },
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

    const parsed = walletSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Invalid wallet address.",
        },
        { status: 400 }
      );
    }

    const changeRequest = await createProfileChangeRequest({
      userId: user.id,
      section: ProfileChangeSection.WALLET,
      payload: {
        network: "BEP20",
        address: parsed.data.address,
      },
    });

    return NextResponse.json(
      {
        message: "USDT wallet change submitted for admin approval.",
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
            "You already have a pending USDT wallet change request.",
        },
        { status: 409 }
      );
    }

    console.error("USDT wallet change submission failed:", error);

    return NextResponse.json(
      { error: "Unable to submit your USDT wallet change request." },
      { status: 500 }
    );
  }
}
