import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const schema = z.object({
  schoolName: z.string().trim().min(2, 'School name is required.').max(160),
  schoolAddress: z.string().trim().min(5, 'School address is required.').max(500),
  contactName: z.string().trim().min(2, 'Contact person is required.').max(100),
  contactPhone: z.string().trim().min(7, 'Valid contact phone is required.').max(30),
  contactEmail: z.string().trim().email('Valid contact email is required.').max(254),
  requestNote: z.string().trim().min(5, 'Additional information is required.').max(1000),
});

const clean = (value?: string | null) => value?.trim() || null;
const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, max-age=0" } });

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return reply({ error: "Please sign in to continue." }, 401);

    const profile = await prisma.user.findUnique({ where: { id: user.id }, select: { postalCode: true, countryCode: true } });
    const pinCode = profile?.postalCode?.trim().toUpperCase() || null;
    if (!pinCode) return reply({
      postalCode: null, school: null, requests: [],
      message: "Please add your postal code to your profile to find your school.",
    });

    const [school, requests] = await Promise.all([
      prisma.school.findUnique({
        where: { pinCode },
        select: { id: true, pinCode: true, schoolName: true, schoolAddress: true, contactName: true, contactPhone: true, contactEmail: true, createdAt: true },
      }),
      prisma.schoolRequest.findMany({
        where: { pinCode, requestedById: user.id },
        orderBy: { createdAt: "desc" },
        select: { id: true, pinCode: true, schoolName: true, schoolAddress: true, requestNote: true, status: true, adminNote: true, reviewedAt: true, createdAt: true },
      }),
    ]);

    return reply({
      postalCode: pinCode, school, requests,
      message: school ? "An approved school is available for your postal code." : "No approved school is currently available for your postal code.",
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
    if (user.isDemo) return reply({ error: "Demo accounts cannot submit school requests." }, 403);

    const profile = await prisma.user.findUnique({ where: { id: user.id }, select: { postalCode: true, countryCode: true } });
    const pinCode = profile?.postalCode?.trim().toUpperCase() || "";
    if (!pinCode) return reply({ error: "Please add your postal code to your profile before requesting a school." }, 400);

    const validPin = profile?.countryCode === "+91"
      ? /^\d{6}$/.test(pinCode)
      : /^[A-Z0-9][A-Z0-9 -]{0,10}[A-Z0-9]$/.test(pinCode);
    if (!validPin) return reply({ error: "Your saved postal code is invalid. Please update your profile." }, 400);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return reply({ error: "Please check the school details and try again.", details: parsed.error.flatten() }, 400);

    const data = parsed.data;
    const created = await prisma.$transaction(async (tx) => {
      if (await tx.school.findUnique({ where: { pinCode }, select: { id: true } })) throw new Error("SCHOOL_EXISTS");
      if (await tx.schoolRequest.findFirst({ where: { pinCode, status: "PENDING" }, select: { id: true } })) throw new Error("REQUEST_PENDING");

      const schoolRequest = await tx.schoolRequest.create({
        data: {
          pinCode, schoolName: data.schoolName,
          schoolAddress: clean(data.schoolAddress), contactName: clean(data.contactName),
          contactPhone: clean(data.contactPhone), contactEmail: clean(data.contactEmail)?.toLowerCase() ?? null,
          requestNote: clean(data.requestNote), requestedById: user.id,
        },
        select: { id: true, pinCode: true, schoolName: true, status: true, createdAt: true },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id, action: "SCHOOL_REQUEST_CREATED",
          entityType: "SchoolRequest", entityId: schoolRequest.id,
          metadata: { pinCode, schoolName: data.schoolName },
        },
      });
      return schoolRequest;
    });

    return reply({ message: "Your school request has been submitted for admin review.", request: created }, 201);
  } catch (error) {
    if (error instanceof Error && error.message === "SCHOOL_EXISTS")
      return reply({ error: "An approved school already exists for your postal code." }, 409);
    if (error instanceof Error && error.message === "REQUEST_PENDING")
      return reply({ error: "A school request is already pending for your postal code." }, 409);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
      return reply({ error: "A school request is already pending for your postal code." }, 409);

    console.error("POST /api/dashboard/school failed:", error);
    return reply({ error: "Unable to submit your school request." }, 500);
  }
}
