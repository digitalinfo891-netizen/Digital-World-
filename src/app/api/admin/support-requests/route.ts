import { NextResponse } from "next/server";
import { Prisma, UserRole } from "@prisma/client";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const reviewSchema = z.object({
  requestId: z.string().trim().min(1),
  status: z.enum(["PENDING", "IN_PROGRESS", "RESOLVED", "REJECTED"]),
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

    if (!user) {
      return reply(
        { error: "You are not authorized to manage support requests." },
        403,
      );
    }

    const requests = await prisma.supportRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        fullName: true,
        mobile: true,
        username: true,
        topic: true,
        message: true,
        status: true,
        adminNote: true,
        reviewedById: true,
        reviewedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return reply({ requests });
  } catch (error) {
    console.error("GET /api/admin/support-requests failed:", error);
    return reply({ error: "Unable to load support requests." }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await adminUser();

    if (!user) {
      return reply(
        { error: "You are not authorized to manage support requests." },
        403,
      );
    }

    const parsed = reviewSchema.safeParse(
      await request.json().catch(() => null),
    );

    if (!parsed.success) {
      return reply(
        {
          error: "Please provide a valid request ID and status.",
          details: parsed.error.flatten(),
        },
        400,
      );
    }

    const { requestId, status, adminNote } = parsed.data;
    const cleanNote = adminNote?.trim() || null;

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.supportRequest.findUnique({
        where: { id: requestId },
        select: {
          id: true,
          status: true,
          topic: true,
          fullName: true,
        },
      });

      if (!existing) {
        throw new Error("REQUEST_NOT_FOUND");
      }

      if (existing.status === status) {
        throw new Error("STATUS_UNCHANGED");
      }

      const reviewedAt = status === "PENDING" ? null : new Date();
      const reviewedById = status === "PENDING" ? null : user.id;

      const claimed = await tx.supportRequest.updateMany({
        where: {
          id: requestId,
          status: existing.status,
        },
        data: {
          status,
          adminNote: cleanNote,
          reviewedById,
          reviewedAt,
        },
      });

      if (claimed.count !== 1) {
        throw new Error("REQUEST_UPDATED_CONCURRENTLY");
      }

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "SUPPORT_REQUEST_STATUS_UPDATED",
          entityType: "SupportRequest",
          entityId: existing.id,
          metadata: {
            previousStatus: existing.status,
            newStatus: status,
            topic: existing.topic,
          },
        },
      });

      return {
        requestId: existing.id,
        previousStatus: existing.status,
        status,
        reviewedAt,
      };
    });

    return reply({
      message: "Support request updated successfully.",
      result,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_NOT_FOUND") {
      return reply({ error: "Support request not found." }, 404);
    }

    if (error instanceof Error && error.message === "STATUS_UNCHANGED") {
      return reply({ error: "The request already has this status." }, 409);
    }

    if (
      error instanceof Error &&
      error.message === "REQUEST_UPDATED_CONCURRENTLY"
    ) {
      return reply(
        { error: "This request was updated by another admin. Please refresh." },
        409,
      );
    }

    console.error("POST /api/admin/support-requests failed:", error);
    return reply({ error: "Unable to update the support request." }, 500);
  }
}