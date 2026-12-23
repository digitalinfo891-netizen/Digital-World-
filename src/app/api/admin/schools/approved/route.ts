import { NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, max-age=0" } });

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user || user.isDemo || (user.role !== UserRole.ADMIN && user.role !== UserRole.SUPER_ADMIN)) return reply({ error: "You are not authorized to view approved schools." }, 403);
    const schools = await prisma.school.findMany({ orderBy: [{ schoolName: "asc" }, { pinCode: "asc" }], select: { id: true, pinCode: true, schoolName: true, schoolAddress: true, contactName: true, contactPhone: true, contactEmail: true, createdAt: true } });
    return reply({ schools, total: schools.length });
  } catch (error) {
    console.error("GET /api/admin/schools/approved failed:", error);
    return reply({ error: "Unable to load approved schools." }, 500);
  }
}