
import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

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

    const currentOwner = await prisma.user.findUnique({
      where: { id: owner.id },
      select: {
        id: true,
        isActive: true,
        isDemo: true,
        binaryPlacement: {
          select: { id: true },
        },
      },
    });

    if (!currentOwner) {
      return NextResponse.json(
        { error: "Owner account not found." },
        { status: 404 },
      );
    }

    const checks = {
      activeAccount: Boolean(
        currentOwner.isActive && !currentOwner.isDemo,
      ),
      binaryPlacement: Boolean(currentOwner.binaryPlacement),
      noBinaryDescendants: false,
      directReferralCapacity: false,
    };

    if (currentOwner.binaryPlacement) {
      const descendants = await prisma.$queryRaw<Array<{ id: string }>>`
        WITH RECURSIVE descendants AS (
          SELECT id
          FROM "BinaryPlacement"
          WHERE "parentId" = ${currentOwner.binaryPlacement.id}

          UNION

          SELECT child.id
          FROM "BinaryPlacement" child
          INNER JOIN descendants parent
            ON child."parentId" = parent.id
        )
        SELECT id FROM descendants
        LIMIT 1
      `;

      checks.noBinaryDescendants = descendants.length === 0;

      // Check actual binary children, not referral sponsor relationships.
      const directBinaryChildren = await prisma.binaryPlacement.count({
        where: {
          parentId: currentOwner.binaryPlacement.id,
        },
      });

      checks.directReferralCapacity =
        directBinaryChildren + 2 <= 2;
    }

    const eligible = Object.values(checks).every(Boolean);

    return NextResponse.json(
      {
        eligible,
        checks,
        accountCounts: {
          1: 2,
          2: 6,
          3: 14,
          4: 30,
          5: 62,
          6: 126,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      },
    );
  } catch (error) {
    console.error("Book a Class eligibility check error:", error);

    return NextResponse.json(
      { error: "Unable to check booking eligibility." },
      { status: 500 },
    );
  }
}
