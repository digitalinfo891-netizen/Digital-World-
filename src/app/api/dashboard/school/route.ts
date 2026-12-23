
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const normalizePinCode = (value: string) =>
  value.trim().toUpperCase().replace(/\s+/g, " ");

const validPinCode = (value: string) =>
  value.length >= 2 &&
  value.length <= 20 &&
  /^[A-Z0-9](?:[A-Z0-9 -]*[A-Z0-9])$/.test(value);

const schema = z.object({
  pinCode: z.string().trim().min(2).max(20),
  schoolName: z.string().trim().min(2, "School name is required.").max(160),
  schoolAddress: z.string().trim().min(5, "School address is required.").max(500),
  contactName: z.string().trim().min(2, "Contact person is required.").max(100),
  contactPhone: z.string().trim().max(30).optional(),
  contactEmail: z.string().trim().max(254).refine((value) => value === "" || z.string().email().safeParse(value).success, "Please enter a valid email address.").optional(),
  requestNote: z.string().trim().max(1000).optional(),
});

const clean = (value?: string | null) => value?.trim() || null;

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return reply({ error: "Please sign in to continue." }, 401);

    const profile = await prisma.user.findUnique({
      where: { id: user.id },
      select: { postalCode: true },
    });

    const requestedPinCode = new URL(request.url).searchParams.get("pinCode");
    const pinCode = normalizePinCode(
      requestedPinCode || profile?.postalCode || ""
    );

    if (!pinCode) {
      return reply({
        postalCode: null,
        profilePostalCode: profile?.postalCode || null,
        school: null,
        requests: [],
        message: "Enter a postal code to find an available school.",
      });
    }

    if (!validPinCode(pinCode)) {
      return reply({ error: "Please enter a valid postal code." }, 400);
    }

    const [school, requests] = await Promise.all([
      prisma.school.findUnique({
        where: { pinCode },
        select: {
          id: true,
          pinCode: true,
          schoolName: true,
          schoolAddress: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
          createdAt: true,
        },
      }),
      prisma.schoolRequest.findMany({
        where: { pinCode, requestedById: user.id },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          pinCode: true,
          schoolName: true,
          schoolAddress: true,
          requestNote: true,
          status: true,
          adminNote: true,
          reviewedAt: true,
          createdAt: true,
        },
      }),
    ]);

    return reply({
      postalCode: pinCode,
      profilePostalCode: profile?.postalCode || null,
      school,
      requests,
      message: school
        ? "An approved school is available for this postal code."
        : "No approved school is currently available for this postal code.",
    });
  } catch (error) {
    console.error("GET /api/dashboard/school failed:", error);
    return reply({ error: "Unable to load school information." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return reply({ error: "Please sign in to continue." }, 401);

    if (user.isDemo) {
      return reply({ error: "Demo accounts cannot submit school requests." }, 403);
    }

    const parsed = schema.safeParse(
      await request.json().catch(() => null)
    );

    if (!parsed.success) {
      return reply({
        error: "Please check the school details and try again.",
        details: parsed.error.flatten(),
      }, 400);
    }

    const data = parsed.data;
    const pinCode = normalizePinCode(data.pinCode);

    if (!validPinCode(pinCode)) {
      return reply({ error: "Please enter a valid postal code." }, 400);
    }

    const created = await prisma.$transaction(async (tx) => {
      if (await tx.school.findUnique({
        where: { pinCode },
        select: { id: true },
      })) {
        throw new Error("SCHOOL_EXISTS");
      }

      if (await tx.schoolRequest.findFirst({
        where: { pinCode, status: "PENDING" },
        select: { id: true },
      })) {
        throw new Error("REQUEST_PENDING");
      }

      const schoolRequest = await tx.schoolRequest.create({
        data: {
          pinCode,
          schoolName: data.schoolName,
          schoolAddress: clean(data.schoolAddress),
          contactName: clean(data.contactName),
          contactPhone: clean(data.contactPhone),
          contactEmail: clean(data.contactEmail)?.toLowerCase() ?? null,
          requestNote: clean(data.requestNote),
          requestedById: user.id,
        },
        select: {
          id: true,
          pinCode: true,
          schoolName: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "SCHOOL_REQUEST_CREATED",
          entityType: "SchoolRequest",
          entityId: schoolRequest.id,
          metadata: { pinCode, schoolName: data.schoolName },
        },
      });

      return schoolRequest;
    });

    return reply({
      message: "Your school request has been submitted for admin review.",
      request: created,
    }, 201);
  } catch (error) {
    if (error instanceof Error && error.message === "SCHOOL_EXISTS") {
      return reply({
        error: "An approved school already exists for this postal code.",
      }, 409);
    }

    if (error instanceof Error && error.message === "REQUEST_PENDING") {
      return reply({
        error: "A school request is already pending for this postal code.",
      }, 409);
    }

    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return reply({
        error: "A school request is already pending for this postal code.",
      }, 409);
    }

    console.error("POST /api/dashboard/school failed:", error);
    return reply({ error: "Unable to submit your school request." }, 500);
  }
}
