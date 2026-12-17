
import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

type ClassMemberRow = {
  placementId: string;
  parentPlacementId: string | null;
  userId: string;
  username: string | null;
  name: string;
  isActive: boolean;
  mustChangePassword: boolean;
  termsAccepted: boolean;
  userCreatedAt: Date;
  position: string | null;
  depth: number;
  relativeLevel: number;
  parentUsername: string | null;
  parentName: string | null;
};

export async function GET() {
  await connection();
  try {
    const owner = await getCurrentUser();

    if (!owner) {
      return NextResponse.json(
        { error: "Please log in to continue." },
        { status: 401 },
      );
    }

    const ownerPlacement = await prisma.binaryPlacement.findUnique({
      where: { userId: owner.id },
      select: {
        id: true,
        depth: true,
      },
    });

    if (!ownerPlacement) {
      return NextResponse.json({
        ok: true,
        summary: {
          totalStudents: 0,
          activeStudents: 0,
          inactiveStudents: 0,
          pendingSetup: 0,
          completedSetup: 0,
          totalLevels: 0,
        },
        levels: [],
        students: [],
      });
    }

    // Traverse the complete binary tree, but return only accounts
    // explicitly created through Book a Class.
    const students = await prisma.$queryRaw<ClassMemberRow[]>`
      WITH RECURSIVE class_tree AS (
        SELECT
          bp.id AS "placementId",
          bp."parentId" AS "parentPlacementId",
          bp.depth,
          bp.position::text AS position,
          u.id AS "userId",
          u.username,
          u.name,
          u."isActive",
          u."mustChangePassword",
          u."termsAccepted",
          u."createdAt" AS "userCreatedAt",
          1 AS "relativeLevel",
          ARRAY[bp.id]::text[] AS path
        FROM "BinaryPlacement" bp
        INNER JOIN "User" u ON u.id = bp."userId"
        WHERE bp."parentId" = ${ownerPlacement.id}

        UNION ALL

        SELECT
          child.id AS "placementId",
          child."parentId" AS "parentPlacementId",
          child.depth,
          child.position::text AS position,
          u.id AS "userId",
          u.username,
          u.name,
          u."isActive",
          u."mustChangePassword",
          u."termsAccepted",
          u."createdAt" AS "userCreatedAt",
          parent."relativeLevel" + 1 AS "relativeLevel",
          parent.path || child.id AS path
        FROM "BinaryPlacement" child
        INNER JOIN class_tree parent
          ON child."parentId" = parent."placementId"
        INNER JOIN "User" u ON u.id = child."userId"
        WHERE parent."relativeLevel" < 111
          AND NOT child.id = ANY(parent.path)
      )
      SELECT
        ct."placementId",
        ct."parentPlacementId",
        ct."userId",
        ct.username,
        ct.name,
        ct."isActive",
        ct."mustChangePassword",
        ct."termsAccepted",
        ct."userCreatedAt",
        ct.position,
        ct.depth,
        ct."relativeLevel",
        parentUser.username AS "parentUsername",
        parentUser.name AS "parentName"
      FROM class_tree ct
      LEFT JOIN "BinaryPlacement" parentPlacement
        ON parentPlacement.id = ct."parentPlacementId"
      LEFT JOIN "User" parentUser
        ON parentUser.id = parentPlacement."userId"
      INNER JOIN "User" classUser
        ON classUser.id = ct."userId"
      WHERE classUser."createdViaBookAClass" = true
      ORDER BY ct."relativeLevel" ASC, ct.position ASC
    `;

    const activeStudents = students.filter(
      (student) => student.isActive,
    ).length;

    const inactiveStudents = students.length - activeStudents;

    const pendingSetup = students.filter(
      (student) =>
        student.mustChangePassword || !student.termsAccepted,
    ).length;

    const completedSetup = students.length - pendingSetup;

    const levelMap = new Map<
      number,
      {
        level: number;
        total: number;
        active: number;
        inactive: number;
        pendingSetup: number;
      }
    >();

    for (const student of students) {
      const level = student.relativeLevel;

      if (!levelMap.has(level)) {
        levelMap.set(level, {
          level,
          total: 0,
          active: 0,
          inactive: 0,
          pendingSetup: 0,
        });
      }

      const entry = levelMap.get(level)!;

      entry.total += 1;

      if (student.isActive) {
        entry.active += 1;
      } else {
        entry.inactive += 1;
      }

      if (student.mustChangePassword || !student.termsAccepted) {
        entry.pendingSetup += 1;
      }
    }

    const levels = Array.from(levelMap.values()).sort(
      (a, b) => a.level - b.level,
    );

    return NextResponse.json({
      ok: true,
      summary: {
        totalStudents: students.length,
        activeStudents,
        inactiveStudents,
        pendingSetup,
        completedSetup,
        totalLevels: levels.length,
      },
      levels,
      students: students.map((student) => ({
        id: student.userId,
        placementId: student.placementId,
        parentPlacementId: student.parentPlacementId,
        username: student.username,
        name: student.name,
        isActive: student.isActive,
        mustChangePassword: student.mustChangePassword,
        termsAccepted: student.termsAccepted,
        setupCompleted:
          !student.mustChangePassword && student.termsAccepted,
        createdAt: student.userCreatedAt,
        position: student.position,
        depth: student.depth,
        level: student.relativeLevel,
        parentUsername: student.parentUsername,
        parentName: student.parentName,
      })),
    });
  } catch (error) {
    console.error("My Classes API error:", error);

    return NextResponse.json(
      { error: "Unable to load your class details. Please try again." },
      { status: 500 },
    );
  }
}
