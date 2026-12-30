
import { NextRequest, NextResponse } from "next/server";
import { LessonType, UserRole } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{
    id: string;
    contentId: string;
  }>;
};

async function adminUser() {
  const user = await getCurrentUser();

  if (
    !user ||
    (user.role !== UserRole.ADMIN &&
      user.role !== UserRole.SUPER_ADMIN) ||
    user.isDemo
  ) {
    return null;
  }

  return user;
}

// =====================================================
// UPDATE MODULE OR LESSON
// =====================================================

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    const user = await adminUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: courseId, contentId } = await params;
    const body = await request.json();

    const {
      kind,
      title,
      type,
      contentUrl,
      textContent,
      durationSec,
      sortOrder,
      isPublished,
    } = body;

    if (kind !== "module" && kind !== "lesson") {
      return NextResponse.json(
        { success: false, message: "Invalid content kind" },
        { status: 400 }
      );
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      return NextResponse.json(
        { success: false, message: "Course not found" },
        { status: 404 }
      );
    }

    if (
      title !== undefined &&
      (typeof title !== "string" || !title.trim())
    ) {
      return NextResponse.json(
        { success: false, message: "Title is required" },
        { status: 400 }
      );
    }

    if (
      sortOrder !== undefined &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid sort order" },
        { status: 400 }
      );
    }

    // Update module
    if (kind === "module") {
      const existingModule = await prisma.courseModule.findFirst({
        where: {
          id: contentId,
          courseId,
        },
        select: { id: true },
      });

      if (!existingModule) {
        return NextResponse.json(
          { success: false, message: "Module not found" },
          { status: 404 }
        );
      }

      const updated = await prisma.courseModule.update({
        where: { id: contentId },
        data: {
          ...(title !== undefined && {
            title: title.trim(),
          }),
          ...(sortOrder !== undefined && { sortOrder }),
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "COURSE_MODULE_UPDATED",
          entityType: "CourseModule",
          entityId: contentId,
          metadata: {
            courseId,
            title: updated.title,
            sortOrder: updated.sortOrder,
          },
        },
      });

      return NextResponse.json({
        success: true,
        message: "Module updated successfully",
        data: updated,
      });
    }

    // Update lesson
    const existingLesson = await prisma.lesson.findFirst({
      where: {
        id: contentId,
        module: { courseId },
      },
      select: { id: true },
    });

    if (!existingLesson) {
      return NextResponse.json(
        { success: false, message: "Lesson not found" },
        { status: 404 }
      );
    }

    if (
      type !== undefined &&
      !Object.values(LessonType).includes(type as LessonType)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid lesson type" },
        { status: 400 }
      );
    }

    if (
      contentUrl !== undefined &&
      contentUrl !== null &&
      (typeof contentUrl !== "string" ||
        (contentUrl.trim() &&
          !/^https?:\/\/\S+$/i.test(contentUrl.trim())))
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid content URL" },
        { status: 400 }
      );
    }

    if (
      textContent !== undefined &&
      textContent !== null &&
      (typeof textContent !== "string" ||
        textContent.length > 100000)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid text content" },
        { status: 400 }
      );
    }

    if (
      durationSec !== undefined &&
      durationSec !== null &&
      (!Number.isInteger(durationSec) ||
        durationSec < 0 ||
        durationSec > 86400)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid lesson duration" },
        { status: 400 }
      );
    }

    if (
      isPublished !== undefined &&
      typeof isPublished !== "boolean"
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid publish status" },
        { status: 400 }
      );
    }

    const updated = await prisma.lesson.update({
      where: { id: contentId },
      data: {
        ...(title !== undefined && {
          title: title.trim(),
        }),
        ...(type !== undefined && {
          type: type as LessonType,
        }),
        ...(contentUrl !== undefined && {
          contentUrl: contentUrl?.trim() || null,
        }),
        ...(textContent !== undefined && {
          textContent: textContent || null,
        }),
        ...(durationSec !== undefined && { durationSec }),
        ...(sortOrder !== undefined && { sortOrder }),
        ...(isPublished !== undefined && { isPublished }),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: "COURSE_LESSON_UPDATED",
        entityType: "Lesson",
        entityId: contentId,
        metadata: {
          courseId,
          title: updated.title,
          type: updated.type,
          isPublished: updated.isPublished,
        },
      },
    });

    return NextResponse.json({
      success: true,
      message: "Lesson updated successfully",
      data: updated,
    });
  } catch (error) {
    console.error("Admin course content PATCH error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to update course content",
      },
      { status: 500 }
    );
  }
}

// =====================================================
// DELETE MODULE OR LESSON
// =====================================================

export async function DELETE(
  _request: NextRequest,
  { params }: RouteContext
) {
  try {
    const user = await adminUser();

    if (!user) {
      return NextResponse.json(
        { success: false, message: "Unauthorized" },
        { status: 401 }
      );
    }

    const { id: courseId, contentId } = await params;

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });

    if (!course) {
      return NextResponse.json(
        { success: false, message: "Course not found" },
        { status: 404 }
      );
    }

    // Check module first.
    const existingModule = await prisma.courseModule.findFirst({
      where: {
        id: contentId,
        courseId,
      },
      include: {
        lessons: {
          select: { id: true },
        },
      },
    });

    if (existingModule) {
      const lessonIds = existingModule.lessons.map(
        (lesson) => lesson.id
      );

      // Protect student project submissions.
      const submissionCount = lessonIds.length
        ? await prisma.projectSubmission.count({
            where: {
              project: {
                lessonId: { in: lessonIds },
              },
            },
          })
        : 0;

      if (submissionCount > 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Cannot delete this module because its lessons contain student project submissions.",
          },
          { status: 409 }
        );
      }

      await prisma.$transaction(async (tx) => {
        await tx.courseModule.delete({
          where: { id: contentId },
        });

        await tx.auditLog.create({
          data: {
            actorId: user.id,
            action: "COURSE_MODULE_DELETED",
            entityType: "CourseModule",
            entityId: contentId,
            metadata: {
              courseId,
              title: existingModule.title,
              deletedLessonCount: lessonIds.length,
            },
          },
        });
      });

      return NextResponse.json({
        success: true,
        message:
          "Module and its lessons deleted successfully.",
      });
    }

    // Otherwise, check lesson.
    const existingLesson = await prisma.lesson.findFirst({
      where: {
        id: contentId,
        module: { courseId },
      },
      include: {
        projects: {
          select: {
            id: true,
            submissions: {
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    if (!existingLesson) {
      return NextResponse.json(
        { success: false, message: "Content not found" },
        { status: 404 }
      );
    }

    const hasSubmissions = existingLesson.projects.some(
      (project) => project.submissions.length > 0
    );

    if (hasSubmissions) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Cannot delete this lesson because it has student project submissions.",
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.lesson.delete({
        where: { id: contentId },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.id,
          action: "COURSE_LESSON_DELETED",
          entityType: "Lesson",
          entityId: contentId,
          metadata: {
            courseId,
            title: existingLesson.title,
            type: existingLesson.type,
          },
        },
      });
    });

    return NextResponse.json({
      success: true,
      message: "Lesson deleted successfully.",
    });
  } catch (error) {
    console.error("Admin course content DELETE error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Unable to delete course content.",
      },
      { status: 500 }
    );
  }
}
