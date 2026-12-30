
import BinaryMatrix, {
  type BinaryMatrixLevel,
  type BinaryMatrixMember,
} from "@/components/dashboard/BinaryMatrix";
import DownlinePdfReport, {
  type DownlinePdfMember,
} from "@/components/dashboard/DownlinePdfReport";
import { requireUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type BinaryDownlineMember = Omit<BinaryMatrixMember, "isActive"> & {
  level: number;
};

type BinaryTreeRow = {
  id: string;
  userId: string;
  name: string;
  createdAt: Date;
  level: number;
  path: string;
};

export default async function BinaryDownlineSection() {
  const user = await requireUser();

  const rootPlacement = await prisma.binaryPlacement.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  const canViewAllLevels =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  const downlineMembers: BinaryDownlineMember[] = [];

  // Fetch the complete binary downline in one recursive database query.
  if (rootPlacement) {
    const binaryTree = await prisma.$queryRaw<BinaryTreeRow[]>`
      WITH RECURSIVE binary_tree AS (
        SELECT
          child.id,
          child."userId",
          member.name,
          member."createdAt",
          1 AS level,
          CASE
            WHEN child.position::text = 'LEFT' THEN '0'
            WHEN child.position::text = 'RIGHT' THEN '1'
            ELSE ''
          END AS path,
          ARRAY[${rootPlacement.id}, child.id]::text[] AS visited
        FROM "BinaryPlacement" child
        INNER JOIN "User" member
          ON member.id = child."userId"
        WHERE child."parentId" = ${rootPlacement.id}

        UNION ALL

        SELECT
          child.id,
          child."userId",
          member.name,
          member."createdAt",
          parent.level + 1,
          CASE
            WHEN child.position::text = 'LEFT' THEN parent.path || '0'
            WHEN child.position::text = 'RIGHT' THEN parent.path || '1'
            ELSE ''
          END AS path,
          array_append(parent.visited, child.id)
        FROM "BinaryPlacement" child
        INNER JOIN binary_tree parent
          ON child."parentId" = parent.id
        INNER JOIN "User" member
          ON member.id = child."userId"
        WHERE NOT child.id = ANY(parent.visited)
          AND (
            ${canViewAllLevels}::boolean
            OR parent.level < 111
          )
      )
      SELECT
        id,
        "userId",
        name,
        "createdAt",
        level,
        path
      FROM binary_tree
      ORDER BY level ASC, path ASC
    `;

    for (const placement of binaryTree) {
      const matrixIndex =
        placement.path.length === placement.level
          ? Number.parseInt(placement.path, 2)
          : null;

      downlineMembers.push({
        id: placement.userId,
        name: placement.name,
        createdAt: placement.createdAt.toISOString(),
        level: placement.level,
        path: placement.path,
        matrixIndex,
      });
    }
  }

  const downlineUserIds = downlineMembers.map(
    (member) => member.id,
  );

  // Fetch PDF details and membership information concurrently.
  const [
    pdfUsers,
    activeEntitlements,
    membershipPaymentGroups,
    creditActivations,
  ] = await Promise.all([
    downlineUserIds.length
      ? prisma.user.findMany({
          where: {
            id: {
              in: downlineUserIds.filter((id) =>
                downlineMembers.some(
                  (member) => member.id === id && member.level <= 11,
                ),
              ),
            },
          },
          select: {
            id: true,
            username: true,
            name: true,
            phoneE164: true,
            createdAt: true,
            referrer: {
              select: {
                id: true,
                name: true,
                username: true,
              },
            },
          },
        })
      : Promise.resolve([]),

    downlineUserIds.length
      ? prisma.entitlement.findMany({
          where: {
            userId: { in: downlineUserIds },
            revokedAt: null,
          },
          select: { userId: true },
        })
      : Promise.resolve([]),

    downlineUserIds.length
      ? prisma.payment.groupBy({
          by: ["userId", "currency"],
          where: {
            userId: { in: downlineUserIds },
            status: "CONFIRMED",
            purpose: "LIFETIME_MEMBERSHIP",
          },
          _sum: { amount: true },
        })
      : Promise.resolve([]),

    downlineUserIds.length
      ? prisma.creditActivation.findMany({
          where: {
            userId: { in: downlineUserIds },
          },
          select: { userId: true },
        })
      : Promise.resolve([]),
  ]);

  // Prepare PDF report data for Levels 1–11 only.
  const pdfMemberLevels = downlineMembers.filter(
    (member) => member.level <= 11,
  );

  const pdfUserById = new Map(
    pdfUsers.map((member) => [member.id, member]),
  );

  const pdfMembersRaw: Omit<
    DownlinePdfMember,
    "isActive"
  >[] = [];

  for (const member of pdfMemberLevels) {
    const details = pdfUserById.get(member.id);

    if (!details) continue;

    pdfMembersRaw.push({
      id: details.id,
      username: details.username,
      name: details.name,
      phoneE164: details.phoneE164,
      createdAt: details.createdAt.toISOString(),
      level: member.level,
      positionSide: member.path.startsWith("0")
        ? "LEFT"
        : member.path.startsWith("1")
          ? "RIGHT"
          : "UNKNOWN",
      sponsorId:
        details.referrer?.username ??
        details.referrer?.id ??
        "-",
      sponsorName: details.referrer?.name ?? "-",
    });
  }

  // Preserve existing active-member calculation.
  const activeMemberIds = new Set([
    ...activeEntitlements.map((item) => item.userId),
    ...creditActivations.map((item) => item.userId),
  ]);

  const pdfMembers: DownlinePdfMember[] = pdfMembersRaw.map(
    (member) => ({
      ...member,
      isActive: activeMemberIds.has(member.id),
    }),
  );

  // Calculate confirmed membership payments by binary level.
  const memberLevelById = new Map(
    downlineMembers.map((member) => [
      member.id,
      member.level,
    ]),
  );

  const paymentTotalsByLevel = new Map<
    number,
    Map<string, Prisma.Decimal>
  >();

  for (const item of membershipPaymentGroups) {
    const level = memberLevelById.get(item.userId);

    if (level === undefined) continue;

    if (!paymentTotalsByLevel.has(level)) {
      paymentTotalsByLevel.set(
        level,
        new Map<string, Prisma.Decimal>(),
      );
    }

    const totals = paymentTotalsByLevel.get(level)!;

    const previous =
      totals.get(item.currency) ?? new Prisma.Decimal(0);

    totals.set(
      item.currency,
      previous.plus(
        item._sum.amount ?? new Prisma.Decimal(0),
      ),
    );
  }

  // Build the existing binary matrix response.
  const downlineLevels = Array.from(
    new Set(
      downlineMembers.map((member) => member.level),
    ),
  ).sort((a, b) => a - b);

  const matrixLevels: BinaryMatrixLevel[] =
    downlineLevels.map((level) => {
      const levelMembers = downlineMembers.filter(
        (member) => member.level === level,
      );

      const members = levelMembers.map((member) => ({
        id: member.id,
        name: member.name,
        createdAt: member.createdAt,
        matrixIndex: member.matrixIndex,
        path: member.path,
        isActive: activeMemberIds.has(member.id),
      }));

      const activeMembers = levelMembers.filter(
        (member) => activeMemberIds.has(member.id),
      ).length;

      const paymentReceived = Array.from(
        paymentTotalsByLevel.get(level)?.entries() ?? [],
      ).map(([currency, amount]) => ({
        currency,
        amount: amount.toString(),
      }));

      return {
        level,
        capacity: 2 ** level,
        members,
        activeMembers,
        inactiveMembers:
          levelMembers.length - activeMembers,
        paymentReceived,
      };
    });

  return (
    <section className="mt-8 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
          My Placement Matrix
        </p>

        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
          View your actual LEFT and RIGHT placements,
          occupied and vacant positions, member status,
          and confirmed membership payments.
        </p>
      </div>

      <BinaryMatrix levels={matrixLevels} />

      <DownlinePdfReport
        members={pdfMembers}
        ownerName={user.name}
      />
    </section>
  );
}
