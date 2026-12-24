
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";


const supportRequestSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name.").max(100),
  mobile: z.string().trim().regex(/^[0-9+\-\s()]{7,20}$/, "Enter a valid mobile number."),
  username: z.string().trim().max(50).optional().default(""),
  topic: z.enum([
  "ACCOUNT_LOGIN",
  "CREDIT_ACTIVATION",
  "WALLET_PAYMENT_REWARDS",
  "COURSE_LEARNING",
  "SCHOOL_INSTITUTE",
  "OTHER",
  ]),
  message: z.string().trim().min(10, "Please describe your issue in at least 10 characters.").max(2000),
  website: z.string().max(0).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const contentLength = Number(request.headers.get("content-length") || 0);

    if (contentLength > 12_000) {
      return NextResponse.json(
        { success: false, message: "Request is too large." },
        { status: 413 },
      );
    }

    if (!request.headers.get("content-type")?.includes("application/json")) {
      return NextResponse.json(
        { success: false, message: "Content-Type must be application/json." },
        { status: 415 },
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid request data." },
        { status: 400 },
      );
    }

    const parsed = supportRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          message: parsed.error.issues[0]?.message || "Please check your details.",
        },
        { status: 400 },
      );
    }

    if (parsed.data.website) {
      return NextResponse.json({
        success: true,
        message: "Your support request has been submitted successfully.",
      });
    }

    const supportRequest = await prisma.supportRequest.create({
      data: {
        fullName: parsed.data.fullName,
        mobile: parsed.data.mobile,
        username: parsed.data.username || null,
        topic: parsed.data.topic,
        message: parsed.data.message,
      },
      select: {
        id: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Your support request has been submitted successfully.",
        requestId: supportRequest.id,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Public support request submission failed:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to submit your request right now. Please try again later.",
      },
      { status: 500 },
    );
  }
}
