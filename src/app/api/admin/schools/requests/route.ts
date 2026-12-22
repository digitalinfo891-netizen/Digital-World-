import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";


const reviewSchema = z.object({
  requestId: z.string().trim().min(1),
  action: z.enum(["APPROVE", "REJECT"]),
  adminNote: z.string().trim().max(1000).optional().nullable(),
});

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });

async function adminUser() {
  const user = await getCurrentUser();
  if (
    !user ||
    user.isDemo ||
    (user.role !== UserRole.ADMIN && user.role !== UserRole.SUPER_ADMIN)
  ) {
    return null;
  }
  return user;
}

export async function GET() {
  try {
    const user = await adminUser();
    if (!user) return reply({ error: "You are not authorized to manage school requests." }, 403);

    const requests = await prisma.schoolRequest.findMany({ where: { status: "PENDING" },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      take: 200,
      select: {
        id: true,
        pinCode: true,
        schoolName: true,
        schoolAddress: true,
        contactName: true,
        contactPhone: true,
        contactEmail: true,
        requestNote: true,
        status: true,
        adminNote: true,
        reviewedAt: true,
        createdAt: true,
        requestedBy: {
          select: {
            id: true,
            name: true,
            email: true,
            phoneE164: true,
            postalCode: true,
          },
        },
        reviewedBy: { select: { id: true, name: true } },
      },
    });

    return reply({ requests });
  } catch (error) {
    console.error("GET /api/admin/schools/requests failed:", error);
    return reply({ error: "Unable to load school requests." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await adminUser();
    if (!user) return reply({ error: "You are not authorized to manage school requests." }, 403);

    const parsed = reviewSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return reply(
        { error: "Please provide a valid request ID and review action.", details: parsed.error.flatten() },
        400,
      );
    }

    const { requestId, action, adminNote } = parsed.data;
    const cleanNote = adminNote?.trim() || null;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.schoolRequest.findUnique({
        where: { id: requestId },
        select: {
          id: true,
          pinCode: true,
          schoolName: true,
          schoolAddress: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
          status: true,
        },
      });

      if (!existing) throw new Error("REQUEST_NOT_FOUND");
      if (existing.status !== "PENDING") throw new Error("REQUEST_ALREADY_REVIEWED");

      const reviewedAt = new Date();
      const claimed = await tx.schoolRequest.updateMany({
        where: { id: requestId, status: "PENDING" },
        data: {
          status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          reviewedById: user.id,
          reviewedAt,
          adminNote: cleanNote,
        },
      });

      if (claimed.count !== 1) throw new Error("REQUEST_ALREADY_REVIEWED");

      let school = null;
      if (action === "APPROVE") {
        school = await tx.school.create({
          data: {
            pinCode: existing.pinCode,
            schoolName: existing.schoolName,
            schoolAddress: existing.schoolAddress,
            contactName: existing.contactName,
            contactPhone: existing.contactPhone,
            contactEmail: existing.contactEmail,
            approvedFromRequestId: existing.id,
          },
          select: { id: true, pinCode: true, schoolName: true, createdAt: true },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: action === "APPROVE" ? "SCHOOL_REQUEST_APPROVED" : "SCHOOL_REQUEST_REJECTED",
          entityType: "SchoolRequest",
          entityId: existing.id,
          metadata: {
            pinCode: existing.pinCode,
            schoolName: existing.schoolName,
            status: action === "APPROVE" ? "APPROVED" : "REJECTED",
          },
        },
      });

      return { requestId: existing.id, status: action === "APPROVE" ? "APPROVED" : "REJECTED", school };
    });

    return reply({
      message: action === "APPROVE" ? "School request approved successfully." : "School request rejected successfully.",
      result,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_NOT_FOUND") {
      return reply({ error: "School request not found." }, 404);
    }
    if (error instanceof Error && error.message === "REQUEST_ALREADY_REVIEWED") {
      return reply({ error: "This school request has already been reviewed." }, 409);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return reply({ error: "A school is already approved for this PIN code." }, 409);
    }
    console.error("POST /api/admin/schools/requests failed:", error);
    return reply({ error: "Unable to process the school request." }, 500);
  }
}
