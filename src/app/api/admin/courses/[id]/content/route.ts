
import { NextResponse } from "next/server";
import { LessonType, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ id: string }> };

async function adminUser() {
  const user = await getCurrentUser();
  return user && !user.isDemo && (user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN)
    ? user
    : null;
}

function validUrl(value: unknown): value is string {
  return typeof value === "string" &&
    value.length <= 2048 &&
    /^https?:\/\/\S+$/i.test(value.trim());
}

export async function GET(_request: Request, { params }: Context) {
  try {
    const admin = await adminUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const course = await prisma.course.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        modules: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            sortOrder: true,
            lessons: {
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                title: true,
                type: true,
                contentUrl: true,
                textContent: true,
                durationSec: true,
                sortOrder: true,
                isPublished: true,
              },
            },
          },
        },
      },
    });

    if (!course) {
      return NextResponse.json(
        { success: false, error: "Course not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, course });
  } catch (error) {
    console.error("Admin course content GET error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to load course content." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request, { params }: Context) {
  try {
    const admin = await adminUser();
    if (!admin) {
      return NextResponse.json(
        { success: false, error: "Admin access required." },
        { status: 403 }
      );
    }

    const { id: courseId } = await params;
    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      return NextResponse.json(
        { success: false, error: "Course not found." },
        { status: 404 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, error: "Invalid content data." },
        { status: 400 }
      );
    }

    const input = body as Record<string, unknown>;
    const title = typeof input.title === "string" ? input.title.trim() : "";

    if (!title || title.length > 200) {
      return NextResponse.json(
        { success: false, error: "Enter a title (maximum 200 characters)." },
        { status: 400 }
      );
    }

    const sortOrder = input.sortOrder === undefined ? 0 : input.sortOrder;
    if (
      typeof sortOrder !== "number" ||
      !Number.isInteger(sortOrder) ||
      sortOrder < 0
    ) {
      return NextResponse.json(
        { success: false, error: "Invalid sort order." },
        { status: 400 }
      );
    }

    if (input.kind === "module") {
      const module = await prisma.$transaction(async (tx) => {
        const created = await tx.courseModule.create({
          data: { title, sortOrder, courseId },
        });

        await tx.auditLog.create({
          data: {
            actorId: admin.id,
            action: "COURSE_MODULE_CREATED",
            entityType: "CourseModule",
            entityId: created.id,
            metadata: { courseId, title },
          },
        });

        return created;
      });

      return NextResponse.json(
        { success: true, module },
        { status: 201 }
      );
    }

    if (input.kind !== "lesson") {
      return NextResponse.json(
        { success: false, error: "Content kind must be module or lesson." },
        { status: 400 }
      );
    }

    const moduleId = typeof input.moduleId === "string" ? input.moduleId : "";
    const module = await prisma.courseModule.findFirst({
      where: { id: moduleId, courseId },
      select: { id: true },
    });

    if (!module) {
      return NextResponse.json(
        { success: false, error: "Select a valid module for this course." },
        { status: 400 }
      );
    }

    if (
      typeof input.type !== "string" ||
      !Object.values(LessonType).includes(input.type as LessonType)
    ) {
      return NextResponse.json(
        { success: false, error: "Select a valid lesson type." },
        { status: 400 }
      );
    }

    const type = input.type as LessonType;
    let contentUrl: string | null = null;

    if (input.contentUrl !== undefined && input.contentUrl !== null && input.contentUrl !== "") {
      if (!validUrl(input.contentUrl)) {
        return NextResponse.json(
          { success: false, error: "Content URL must be a valid HTTP(S) URL." },
          { status: 400 }
        );
      }
      contentUrl = input.contentUrl.trim();
    }

    const textContent =
      input.textContent === undefined || input.textContent === null
        ? null
        : typeof input.textContent === "string" &&
            input.textContent.length <= 100000
          ? input.textContent
          : null;

    if (
      input.textContent !== undefined &&
      input.textContent !== null &&
      textContent === null
    ) {
      return NextResponse.json(
        { success: false, error: "Lesson text must be up to 100,000 characters." },
        { status: 400 }
      );
    }

    const durationSec =
      input.durationSec === undefined ||
      input.durationSec === null ||
      input.durationSec === ""
        ? null
        : input.durationSec;

    if (
      durationSec !== null &&
      (typeof durationSec !== "number" ||
        !Number.isInteger(durationSec) ||
        durationSec < 0 ||
        durationSec > 86400)
    ) {
      return NextResponse.json(
        { success: false, error: "Duration must be between 0 and 86400 seconds." },
        { status: 400 }
      );
    }

    const isPublished =
      input.isPublished === undefined ? false : input.isPublished;

    if (typeof isPublished !== "boolean") {
      return NextResponse.json(
        { success: false, error: "Invalid publish setting." },
        { status: 400 }
      );
    }

    const lesson = await prisma.$transaction(async (tx) => {
      const created = await tx.lesson.create({
        data: {
          title,
          type,
          contentUrl,
          textContent,
          durationSec,
          sortOrder,
          isPublished,
          moduleId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: admin.id,
          action: "COURSE_LESSON_CREATED",
          entityType: "Lesson",
          entityId: created.id,
          metadata: { courseId, moduleId, title, type, isPublished },
        },
      });

      return created;
    });

    return NextResponse.json(
      { success: true, lesson },
      { status: 201 }
    );
  } catch (error) {
    console.error("Admin course content POST error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to save course content." },
      { status: 500 }
    );
  }
}
