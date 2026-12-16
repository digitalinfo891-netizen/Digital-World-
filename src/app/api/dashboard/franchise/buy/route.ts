
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { processRegistrationBaseRewardsBatch } from "@/lib/referral-rewards";

const REGISTRATION_LOCK_ID = BigInt("7319042712345");

const schema = z.object({
  level: z.number().int().min(1).max(6),
  password: z.string().min(8).max(128),
  confirmPassword: z.string().min(8).max(128),
  declarationAccepted: z.literal(true),
});

type PlannedNode = {
  parentIndex: number;
  position: "LEFT" | "RIGHT";
  depth: number;
};

type GeneratedCredentials = {
  usernames: string[];
  referralCodes: string[];
};

async function generateCredentials(
  tx: Prisma.TransactionClient,
  count: number,
): Promise<GeneratedCredentials> {
  let usernames: string[] = [];
  let referralCodes: string[] = [];

  const reservedUsernames = new Set<string>();
  const reservedReferralCodes = new Set<string>();

  while (usernames.length < count || referralCodes.length < count) {
    while (usernames.length < count) {
      const candidate = `d${randomBytes(4).toString("hex")}`;

      if (!reservedUsernames.has(candidate)) {
        reservedUsernames.add(candidate);
        usernames.push(candidate);
      }
    }

    while (referralCodes.length < count) {
      const candidate = `DR${randomBytes(5).toString("hex").toUpperCase()}`;

      if (!reservedReferralCodes.has(candidate)) {
        reservedReferralCodes.add(candidate);
        referralCodes.push(candidate);
      }
    }

    const existing = await tx.user.findMany({
      where: {
        OR: [
          { username: { in: usernames } },
          { referralCode: { in: referralCodes } },
        ],
      },
      select: {
        username: true,
        referralCode: true,
      },
    });

    const existingUsernames = new Set(
      existing.map((user) => user.username).filter(Boolean),
    );

    const existingReferralCodes = new Set(
      existing.map((user) => user.referralCode).filter(Boolean),
    );

    usernames = usernames.filter(
      (username) => !existingUsernames.has(username),
    );

    referralCodes = referralCodes.filter(
      (code) => !existingReferralCodes.has(code),
    );
  }

  return { usernames, referralCodes };
}

export async function POST(request: NextRequest) {
  try {
    const owner = await getCurrentUser();

    if (!owner) {
      return NextResponse.json(
        { error: "Please log in to continue." },
        { status: 401 },
      );
    }

    const parsed = schema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Please provide valid booking details and accept the declaration.",
        },
        { status: 400 },
      );
    }

    const { level, password, confirmPassword } = parsed.data;

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 },
      );
    }

    const accountCount = 2 ** (level + 1) - 2;
    const passwordHash = await bcrypt.hash(password, 12);

    // Build the complete tree in breadth-first order.
    const plannedNodes: PlannedNode[] = [];
    let previousLevel: number[] = [];

    for (let currentLevel = 1; currentLevel <= level; currentLevel++) {
      const currentIndexes: number[] = [];

      for (let i = 0; i < 2 ** currentLevel; i++) {
        const parentIndex =
          currentLevel === 1
            ? -1
            : previousLevel[Math.floor(i / 2)];

        const position: "LEFT" | "RIGHT" =
          i % 2 === 0 ? "LEFT" : "RIGHT";

        currentIndexes.push(plannedNodes.length);

        plannedNodes.push({
          parentIndex,
          position,
          depth: currentLevel,
        });
      }

      previousLevel = currentIndexes;
    }

    const credentials = await prisma.$transaction(
      async (tx) => {
        // Serialize Book a Class and normal registration operations.
        await tx.$queryRaw<Array<{ locked: number }>>`
          SELECT 1::int AS locked
          FROM (
            SELECT pg_advisory_xact_lock(${REGISTRATION_LOCK_ID})
          ) AS lock_result
        `;

        const currentOwner = await tx.user.findUnique({
          where: { id: owner.id },
          select: {
            id: true,
            isActive: true,
            isDemo: true,
            binaryPlacement: {
              select: {
                id: true,
                depth: true,
              },
            },
          },
        });

        if (!currentOwner || !currentOwner.isActive || currentOwner.isDemo) {
          throw new Error("OWNER_NOT_ELIGIBLE");
        }

        if (!currentOwner.binaryPlacement) {
          throw new Error("OWNER_PLACEMENT_MISSING");
        }

        // Booking is allowed only when the owner has no binary descendants.
        // This check uses the actual binary tree, not referral sponsor counts.
        const descendants = await tx.$queryRaw<Array<{ id: string }>>`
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

        if (descendants.length > 0) {
          throw new Error("EXISTING_BINARY_DESCENDANTS");
        }

        const generated = await generateCredentials(tx, accountCount);

        // Store the returned IDs by planned tree index.
        const createdUsers: Array<{
          id: string;
          username: string;
          placementId: string;
        } | null> = Array(plannedNodes.length).fill(null);

        // Insert users and placements one level at a time.
        // This guarantees that every parent ID exists before its children.
        for (let currentLevel = 1; currentLevel <= level; currentLevel++) {
          const levelIndexes = plannedNodes
            .map((node, index) => ({ node, index }))
            .filter(({ node }) => node.depth === currentLevel)
            .map(({ index }) => index);

          const userData = levelIndexes.map((index) => {
            const node = plannedNodes[index];

            const parentUserId =
              node.parentIndex === -1
                ? currentOwner.id
                : createdUsers[node.parentIndex]?.id;

            if (!parentUserId) {
              throw new Error("PARENT_USER_MAPPING_FAILED");
            }

            const username = generated.usernames[index];
            const referralCode = generated.referralCodes[index];

            return {
              name: username,
              username,
              referralCode,
              email: null,
              countryCode: null,
              phoneE164: null,
              postalCode: null,
              passwordHash,
              role: "LEARNER" as const,
              isActive: true,
              isDemo: false,
              mustChangePassword: true,
              createdViaBookAClass: true,
              termsAccepted: false,
              termsAcceptedAt: null,
              termsVersion: null,
              referredById: parentUserId,
            };
          });

          const insertedUsers = await tx.user.createManyAndReturn({
            data: userData,
            select: {
              id: true,
              username: true,
            },
          });

          if (insertedUsers.length !== levelIndexes.length) {
            throw new Error("USER_BULK_INSERT_COUNT_MISMATCH");
          }

          const usersByUsername = new Map(
            insertedUsers.map((user) => [user.username, user.id]),
          );

          const placementData = levelIndexes.map((index) => {
            const node = plannedNodes[index];
            const username = generated.usernames[index];
            const userId = usersByUsername.get(username);

            const parentPlacementId =
              node.parentIndex === -1
                ? currentOwner.binaryPlacement!.id
                : createdUsers[node.parentIndex]?.placementId;

            if (!userId || !parentPlacementId) {
              throw new Error("PLACEMENT_PARENT_MAPPING_FAILED");
            }

            return {
              userId,
              parentId: parentPlacementId,
              position: node.position,
              depth: currentOwner.binaryPlacement!.depth + node.depth,
            };
          });

          const insertedPlacements =
            await tx.binaryPlacement.createManyAndReturn({
              data: placementData,
              select: {
                id: true,
                userId: true,
              },
            });

          if (insertedPlacements.length !== levelIndexes.length) {
            throw new Error("PLACEMENT_BULK_INSERT_COUNT_MISMATCH");
          }

          const placementByUserId = new Map(
            insertedPlacements.map((placement) => [
              placement.userId,
              placement.id,
            ]),
          );

          for (const index of levelIndexes) {
            const username = generated.usernames[index];
            const userId = usersByUsername.get(username);

            if (!userId) {
              throw new Error("USER_ID_MAPPING_FAILED");
            }

            const placementId = placementByUserId.get(userId);

            if (!placementId) {
              throw new Error("PLACEMENT_ID_MAPPING_FAILED");
            }

            createdUsers[index] = {
              id: userId,
              username,
              placementId,
            };
          }
        }

        const completeUsers = createdUsers.filter(
          (account): account is NonNullable<typeof account> =>
            account !== null,
        );

        if (completeUsers.length !== accountCount) {
          throw new Error("ACCOUNT_COUNT_MISMATCH");
        }

        // Preserve the original BASE reward rules and idempotency.
        await processRegistrationBaseRewardsBatch(
          tx,
          completeUsers.map((account) => account.id),
        );

        return completeUsers.map((account) => ({
          username: account.username,
        }));
      },
      {
        maxWait: 10000,
        timeout: 120000,
      },
    );

    return NextResponse.json({
      ok: true,
      message: "Class accounts created successfully.",
      level,
      accountCount,
      accounts: credentials,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";

    const errors: Record<string, { error: string; status: number }> = {
      OWNER_NOT_ELIGIBLE: {
        error: "Your account is not eligible to book a class.",
        status: 403,
      },
      OWNER_PLACEMENT_MISSING: {
        error: "Your binary placement is missing. Please contact support.",
        status: 409,
      },
      EXISTING_BINARY_DESCENDANTS: {
        error:
          "Class booking is available only when you have no existing binary descendants.",
        status: 409,
      },
      PARENT_USER_MAPPING_FAILED: {
        error: "Unable to map the class tree. Please contact support.",
        status: 500,
      },
      PLACEMENT_PARENT_MAPPING_FAILED: {
        error: "Unable to map binary placements. Please contact support.",
        status: 500,
      },
      USER_ID_MAPPING_FAILED: {
        error: "Unable to verify created accounts. Please contact support.",
        status: 500,
      },
      PLACEMENT_ID_MAPPING_FAILED: {
        error: "Unable to verify binary placements. Please contact support.",
        status: 500,
      },
      USER_BULK_INSERT_COUNT_MISMATCH: {
        error: "Account creation could not be verified. Please contact support.",
        status: 500,
      },
      PLACEMENT_BULK_INSERT_COUNT_MISMATCH: {
        error: "Binary placement creation could not be verified. Please contact support.",
        status: 500,
      },
      ACCOUNT_COUNT_MISMATCH: {
        error: "The expected account count could not be verified. Please contact support.",
        status: 500,
      },
    };

    const knownError = errors[message];

    if (knownError) {
      return NextResponse.json(knownError, { status: knownError.status });
    }

    console.error("Book a Class API error:", error);

    return NextResponse.json(
      {
        error:
          "Booking could not be confirmed. Do not retry until the account and binary placement status has been checked by support.",
      },
      { status: 500 },
    );
  }
}
