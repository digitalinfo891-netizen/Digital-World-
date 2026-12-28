import BinaryMatrix, { type BinaryMatrixLevel, type BinaryMatrixMember } from "@/components/dashboard/BinaryMatrix";
import { requireUser } from "@/lib/auth";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type BinaryDownlineMember = Omit<BinaryMatrixMember, "isActive"> & { level: number };

export default async function BinaryDownlineSection() {
  const user = await requireUser();
  const downlineMembers: BinaryDownlineMember[] = [];
  const rootPlacement = await prisma.binaryPlacement.findUnique({ where: { userId: user.id }, select: { id: true } });
  const visitedPlacementIds = new Set<string>();
  const pathByPlacementId = new Map<string, string>();
  let frontierPlacementIds = rootPlacement ? [rootPlacement.id] : [];

  if (rootPlacement) {
    visitedPlacementIds.add(rootPlacement.id);
    pathByPlacementId.set(rootPlacement.id, "");
  }

  const canViewAllLevels =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  for (
    let level = 1;
    frontierPlacementIds.length > 0 &&
      (canViewAllLevels || level <= 111);
    level++
  ) {
    const childPlacements = await prisma.binaryPlacement.findMany({
      where: { parentId: { in: frontierPlacementIds } },
      select: { id: true, parentId: true, position: true, user: { select: { id: true, name: true, createdAt: true } } },
      orderBy: [{ parentId: "asc" }, { position: "asc" }],
    });
    const nextFrontier: string[] = [];

    for (const placement of childPlacements) {
      if (visitedPlacementIds.has(placement.id)) continue;
      visitedPlacementIds.add(placement.id);
      nextFrontier.push(placement.id);
      const parentPath = placement.parentId ? pathByPlacementId.get(placement.parentId) : undefined;
      const path = parentPath !== undefined && placement.position === "LEFT" ? `${parentPath}0` : parentPath !== undefined && placement.position === "RIGHT" ? `${parentPath}1` : "";
      pathByPlacementId.set(placement.id, path);
      const matrixIndex = path.length === level ? Number.parseInt(path, 2) : null;
      downlineMembers.push({ id: placement.user.id, name: placement.user.name, createdAt: placement.user.createdAt.toISOString(), level, path, matrixIndex });
    }
    frontierPlacementIds = nextFrontier;
  }

  const downlineUserIds = downlineMembers.map((member) => member.id);
  const memberLevelById = new Map(downlineMembers.map((member) => [member.id, member.level]));
  const [activeEntitlements, membershipPaymentGroups] = await Promise.all([
    prisma.entitlement.findMany({ where: { userId: { in: downlineUserIds }, revokedAt: null }, select: { userId: true } }),
    prisma.payment.groupBy({
      by: ["userId", "currency"],
      where: { userId: { in: downlineUserIds }, status: "CONFIRMED", purpose: "LIFETIME_MEMBERSHIP" },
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

  const downlineLevels = Array.from(new Set([...downlineMembers.map((member) => member.level), 12, 13])).sort((a, b) => a - b);
  const matrixLevels: BinaryMatrixLevel[] = downlineLevels.map((level) => {
    const levelMembers = downlineMembers.filter((member) => member.level === level);
    const members = levelMembers.map((member) => ({ id: member.id, name: member.name, createdAt: member.createdAt, matrixIndex: member.matrixIndex, path: member.path, isActive: activeMemberIds.has(member.id) }));
    const activeMembers = levelMembers.filter((member) => activeMemberIds.has(member.id)).length;
    const paymentReceived = Array.from(paymentTotalsByLevel.get(level)?.entries() ?? []).map(([currency, amount]) => ({ currency, amount: amount.toString() }));
    return { level, capacity: 2 ** level, simulationTarget: level === 12 ? 4050 : level === 13 ? 8160 : 0, members, activeMembers, inactiveMembers: levelMembers.length - activeMembers, paymentReceived };
  });

  return (
    <section className="mt-8 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-300">My Placement Matrix</p>
        <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">View your actual LEFT and RIGHT placements, occupied and vacant positions, member status, and confirmed membership payments.</p>
      </div>
      <BinaryMatrix levels={matrixLevels} />
    </section>
  );
}
