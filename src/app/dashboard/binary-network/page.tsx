
import BinaryMatrix, {
  type BinaryMatrixLevel,
  type BinaryMatrixMember,
} from "@/components/dashboard/BinaryMatrix";
import { requireUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const instant = false;

type BinaryDownlineMember = Omit<BinaryMatrixMember, "isActive"> & {
  level: number;
};

export default async function RewardsPage() {
  const user = await requireUser();

  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      referralCode: true,
      demoConvertedAt: true,
    },
  });

  const downlineMembers: BinaryDownlineMember[] = [];

  const rootPlacement = await prisma.binaryPlacement.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  const visitedPlacementIds = new Set<string>();
  const pathByPlacementId = new Map<string, string>();

  let frontierPlacementIds = rootPlacement ? [rootPlacement.id] : [];

  if (rootPlacement) {
    visitedPlacementIds.add(rootPlacement.id);
    pathByPlacementId.set(rootPlacement.id, "");
  }

  // Traverse the real binary tree and calculate each complete L/R path.
  const canViewAllLevels =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  for (
    let level = 1;
    frontierPlacementIds.length > 0 && (canViewAllLevels || level <= 111);
    level++
  ) {
    const childPlacements = await prisma.binaryPlacement.findMany({
      where: {
        parentId: {
          in: frontierPlacementIds,
        },
      },
      select: {
        id: true,
        parentId: true,
        position: true,
        user: {
          select: {
            id: true,
            name: true,
            createdAt: true,
          },
        },
      },
      orderBy: [
        { parentId: "asc" },
        { position: "asc" },
      ],
    });

    const nextFrontier: string[] = [];

    for (const placement of childPlacements) {
      if (visitedPlacementIds.has(placement.id)) continue;

      visitedPlacementIds.add(placement.id);
      nextFrontier.push(placement.id);

      const parentPath = placement.parentId
        ? pathByPlacementId.get(placement.parentId)
        : undefined;

      const path =
        parentPath !== undefined && placement.position === "LEFT"
          ? `${parentPath}0`
          : parentPath !== undefined && placement.position === "RIGHT"
            ? `${parentPath}1`
            : "";

      pathByPlacementId.set(placement.id, path);

      const matrixIndex =
        path.length === level ? Number.parseInt(path, 2) : null;

      downlineMembers.push({
        id: placement.user.id,
        name: placement.user.name,
        createdAt: placement.user.createdAt.toISOString(),
        level,
        path,
        matrixIndex,
      });
    }

    frontierPlacementIds = nextFrontier;
  }

  const downlineUserIds = downlineMembers.map((member) => member.id);
  const memberLevelById = new Map(downlineMembers.map((member) => [member.id, member.level]));

  const [activeEntitlements, membershipPaymentGroups] = await Promise.all([
    prisma.entitlement.findMany({
      where: { userId: { in: downlineUserIds }, revokedAt: null },
      select: { userId: true },
    }),
    prisma.payment.groupBy({
      by: ["userId", "currency"],
      where: {
        userId: { in: downlineUserIds },
        status: "CONFIRMED",
        purpose: "LIFETIME_MEMBERSHIP",
      },
      _sum: { amount: true },
    }),
  ]);

  const creditActivations = downlineUserIds.length ? await prisma.creditActivation.findMany({ where: { userId: { in: downlineUserIds } }, select: { userId: true } }) : []; const activeMemberIds = new Set([...activeEntitlements.map((item) => item.userId), ...creditActivations.map((item) => item.userId)]);
  const paymentTotalsByLevel = new Map<number, Map<string, Prisma.Decimal>>();

  for (const item of membershipPaymentGroups) {
    const level = memberLevelById.get(item.userId);
    if (level === undefined) continue;
    if (!paymentTotalsByLevel.has(level)) paymentTotalsByLevel.set(level, new Map());
    const totals = paymentTotalsByLevel.get(level)!;
    const previous = totals.get(item.currency) ?? new Prisma.Decimal(0);
    totals.set(item.currency, previous.plus(item._sum.amount ?? new Prisma.Decimal(0)));
  }
  const downlineLevels = Array.from(
    new Set([...downlineMembers.map((member) => member.level), 12, 13]),
  ).sort((a, b) => a - b);

  const matrixLevels: BinaryMatrixLevel[] = downlineLevels.map((level) => {
    const levelMembers = downlineMembers.filter((member) => member.level === level);
    const members = levelMembers.map((member) => ({
      id: member.id,
      name: member.name,
      createdAt: member.createdAt,
      matrixIndex: member.matrixIndex,
      path: member.path,
      isActive: activeMemberIds.has(member.id),
    }));
    const activeMembers = levelMembers.filter((member) => activeMemberIds.has(member.id)).length;
    const paymentReceived = Array.from(paymentTotalsByLevel.get(level)?.entries() ?? []).map(
      ([currency, amount]) => ({ currency, amount: amount.toString() }),
    );
    return {
      level,
      capacity: 2 ** level,
      simulationTarget: level === 12 ? 4050 : level === 13 ? 8160 : 0,
      members,
      activeMembers,
      inactiveMembers: levelMembers.length - activeMembers,
      paymentReceived,
    };
  });
  // Referral reward statistics remain separate from binary placement.
  const [totalReferrals, rewardedReferralMembers] = await Promise.all([
    prisma.user.count({
      where: {
        referredById: user.id,
      },
    }),

    prisma.rewardLedger.findMany({
      where: {
        userId: user.id,
        type: "REFERRAL_BONUS",
        referredUserId: { not: null },
        ...(currentUser?.demoConvertedAt
          ? { createdAt: { gte: currentUser.demoConvertedAt } }
          : {}),
      },
      distinct: ["referredUserId"],
      select: { referredUserId: true },
    }),
  ]);

  return (
    <main className="dw-referral-page mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mt-6 rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-700 p-6 text-white shadow-lg sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-100">
          Digital World Referral Programme
        </p>

        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">
          Binary Referral Network
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
          View your actual binary placement matrix, occupied positions,
          vacant positions, and separate referral reward progress.
        </p>
      </header>

      <section className="mt-8 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              Binary placement network
            </p>

            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
              My Binary Placement Matrix
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Every member is assigned a matrix position using their complete
              LEFT/RIGHT ancestry path from your account.
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
              Total binary downline
            </p>

            <p className="mt-1 text-2xl font-extrabold text-emerald-900">
              {downlineMembers.length}
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">Direct referrals</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {totalReferrals}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">Binary levels occupied</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {downlineLevels.length}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-800">
              Rewarded downline members
            </p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900">
              {rewardedReferralMembers.length}
            </p>
          </div>
        </div>

        <div className="mt-7 flex justify-center">
          <div className="w-full max-w-xs rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center shadow-sm">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 text-lg font-bold text-white">
              Y
            </div>

            <p className="mt-2 font-extrabold text-emerald-950">
              Your Binary Tree Root
            </p>

            <p className="mt-1 break-all text-xs text-emerald-800">
              {currentUser?.referralCode ?? "Referral code unavailable"}
            </p>
          </div>
        </div>

        <BinaryMatrix levels={matrixLevels} />

        <p className="mt-5 text-xs leading-5 text-slate-500">
          Binary placement and referral rewards are separate systems.
          Matrix positions are calculated from existing binary parent-child
          relationships. No placement or reward records are modified by this
          page.
        </p>
      </section>
    </main>
  );
}
