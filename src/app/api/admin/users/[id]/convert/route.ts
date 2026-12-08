import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const REGISTRATION_LOCK_ID = BigInt("7319042712345");

const schema = z.object({
  name: z.string().trim().max(80).optional(),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9]{1,9}$/),
  email: z.union([
    z.string().trim().email().max(254),
    z.literal(""),
    z.null(),
  ]).optional(),
  countryCode: z.string().regex(/^\+\d{1,4}$/),
  phoneE164: z.string().regex(/^\+[1-9]\d{6,14}$/),
  postalCode: z.string().trim().min(2).max(16),
  password: z.string().min(8).max(128),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentUser();

    if (!admin) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 },
      );
    }

    if (
      admin.role !== UserRole.ADMIN &&
      admin.role !== UserRole.SUPER_ADMIN
    ) {
      return NextResponse.json(
        { error: "Admin access required." },
        { status: 403 },
      );
    }

    const { id } = await params;

    if (!id || id.length > 128) {
      return NextResponse.json(
        { error: "Invalid user ID." },
        { status: 400 },
      );
    }

    const body = await request.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Please check the conversion details.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const {
      username,
      countryCode,
      phoneE164,
      postalCode,
      password,
    } = parsed.data;

    const emailValue = parsed.data.email?.trim().toLowerCase() || null;
    const nameValue = parsed.data.name?.trim() || null;
    const normalizedPostalCode = postalCode.trim().toUpperCase();

    if (!phoneE164.startsWith(countryCode)) {
      return NextResponse.json(
        { error: "The mobile number does not match the selected country code." },
        { status: 400 },
      );
    }

    if (
      countryCode === "+91" &&
      !/^\+91[6-9]\d{9}$/.test(phoneE164)
    ) {
      return NextResponse.json(
        { error: "Enter a valid 10-digit Indian mobile number." },
        { status: 400 },
      );
    }

    if (
      countryCode === "+91" &&
      !/^\d{6}$/.test(normalizedPostalCode)
    ) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit Indian PIN code." },
        { status: 400 },
      );
    }

    if (
      countryCode !== "+91" &&
      !/^[A-Z0-9][A-Z0-9 -]{0,10}[A-Z0-9]$/.test(normalizedPostalCode)
    ) {
      return NextResponse.json(
        { error: "Enter a valid postal or ZIP code for your country." },
        { status: 400 },
      );
    }

    if (countryCode !== "+91" && !emailValue) {
      return NextResponse.json(
        { error: "Email is required for international accounts." },
        { status: 400 },
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const convertedUser = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ locked: number }>>`
        SELECT 1::int AS locked
        FROM (
          SELECT pg_advisory_xact_lock(${REGISTRATION_LOCK_ID})
        ) AS lock_result
      `;

      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "User"
        WHERE "id" = ${id}
        FOR UPDATE
      `;

      if (lockedRows.length === 0) {
        throw new Error("USER_NOT_FOUND");
      }

      const existing = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          countryCode: true,
          phoneE164: true,
          postalCode: true,
          isDemo: true,
          demoBatchId: true,
          emailVerified: true,
        },
      });

      if (!existing) throw new Error("USER_NOT_FOUND");
      if (!existing.isDemo) throw new Error("NOT_DEMO_USER");

      const duplicateUsername = await tx.user.findFirst({
        where: {
          username,
          id: { not: id },
        },
        select: { id: true },
      });

      if (duplicateUsername) throw new Error("DUPLICATE_USERNAME");

      if (emailValue) {
        const emailCount = await tx.user.count({
          where: {
            id: { not: id },
            email: { equals: emailValue, mode: "insensitive" },
          },
        });

        if (emailCount >= 32) throw new Error("EMAIL_LIMIT_REACHED");
      }

      const phoneCount = await tx.user.count({
        where: {
          id: { not: id },
          phoneE164,
        },
      });

      if (phoneCount >= 32) throw new Error("PHONE_LIMIT_REACHED");

      const now = new Date();
      const emailChanged =
        (existing.email?.trim().toLowerCase() || null) !== emailValue;

      const updated = await tx.user.update({
        where: { id },
        data: {
          name: nameValue || existing.name,
          username,
          email: emailValue,
          countryCode,
          phoneE164,
          postalCode: normalizedPostalCode,
          passwordHash,
          authVersion: { increment: 1 },
          isDemo: false,
          demoConvertedAt: now,
          demoConvertedById: admin.id,
          ...(emailChanged ? { emailVerified: null } : {}),
        },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          countryCode: true,
          phoneE164: true,
          postalCode: true,
          isDemo: true,
          demoConvertedAt: true,
          demoBatchId: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: "DEMO_USER_CONVERTED",
          entityType: "User",
          entityId: existing.id,
          metadata: {
            previousUsername: existing.username,
            newUsername: username,
            previousEmail: existing.email,
            newEmail: emailValue,
            previousPhone: existing.phoneE164,
            newPhone: phoneE164,
            demoBatchId: existing.demoBatchId,
            convertedAt: now.toISOString(),
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      ok: true,
      message: "Demo account successfully converted to a genuine account.",
      user: convertedUser,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "A unique account detail already exists. Please review the username and try again." },
        { status: 409 },
      );
    }

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const errorCode = error instanceof Error ? error.message : "";

    const knownErrors: Record<string, { message: string; status: number }> = {
      USER_NOT_FOUND: {
        message: "User not found.",
        status: 404,
      },
      NOT_DEMO_USER: {
        message: "This account is already genuine and cannot be converted again.",
        status: 409,
      },
      DUPLICATE_USERNAME: {
        message: "This username is already taken. Please choose another.",
        status: 409,
      },
      EMAIL_LIMIT_REACHED: {
        message: "This email address is already used by 32 accounts.",
        status: 409,
      },
      PHONE_LIMIT_REACHED: {
        message: "This mobile number is already used by 32 accounts.",
        status: 409,
      },
    };

    if (knownErrors[errorCode]) {
      return NextResponse.json(
        { error: knownErrors[errorCode].message },
        { status: knownErrors[errorCode].status },
      );
    }

    console.error("Demo account conversion failed:", error);

    return NextResponse.json(
      { error: "Account conversion could not be completed." },
      { status: 500 },
    );
  }
}
