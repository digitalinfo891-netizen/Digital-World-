export const instant = false;
import { randomBytes } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import AccountDashboard from "@/components/account/AccountDashboard";

export default async function AccountPage() {
  const user = await requireUser();
  let referralCode: string | null = null;
  for (let attempt = 0; attempt < 5 && !referralCode; attempt++) {
    const current = await prisma.user.findUnique({ where: { id: user.id }, select: { referralCode: true } });
    if (current?.referralCode) { referralCode = current.referralCode; break; }
    const candidate = `DR${randomBytes(5).toString("hex").toUpperCase()}`;
    try {
      const updated = await prisma.user.update({ where: { id: user.id }, data: { referralCode: candidate }, select: { referralCode: true } });
      referralCode = updated.referralCode;
    } catch { /* Retry a unique-code collision. */ }
  }
  const [profile, totalReferrals, referrals] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { id: true, name: true, email: true, countryCode: true, phoneE164: true, postalCode: true, referralCode: true, role: true, createdAt: true, emailVerified: true } }),
    prisma.user.count({ where: { referredById: user.id } }),
    prisma.user.findMany({ where: { referredById: user.id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, name: true, createdAt: true } }),
  ]);
  if (!profile) throw new Error("Account profile not found.");
  const root = await prisma.binaryPlacement.findUnique({ where: { userId: user.id }, select: { id: true } });
  const visited = new Set<string>();
  const branchByPlacement = new Map<string, "LEFT" | "RIGHT">();
  const branchByUser = new Map<string, "LEFT" | "RIGHT">();
  let frontier = root ? [root.id] : [];
  if (root) visited.add(root.id);
  let totalMembers = 0, leftTotal = 0, rightTotal = 0;
  const canViewAllLevels =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  let currentLevel = 0;

  while (
    frontier.length > 0 &&
    (canViewAllLevels || currentLevel < 111)
  ) {
    currentLevel++;
    const children = await prisma.binaryPlacement.findMany({ where: { parentId: { in: frontier } }, select: { id: true, userId: true, parentId: true, position: true } });
    const next: string[] = [];
    for (const placement of children) {
      if (visited.has(placement.id)) continue;
      visited.add(placement.id); next.push(placement.id);
      const branch = placement.parentId === root?.id ? placement.position : placement.parentId ? branchByPlacement.get(placement.parentId) : undefined;
      if (branch !== "LEFT" && branch !== "RIGHT") continue;
      branchByPlacement.set(placement.id, branch); branchByUser.set(placement.userId, branch); totalMembers++;
      if (branch === "LEFT") leftTotal++; else rightTotal++;
    }
    frontier = next;
  }
  const downlineUserIds = [...branchByUser.keys()];
  const activeEntitlements = downlineUserIds.length ? await prisma.entitlement.findMany({ where: { userId: { in: downlineUserIds }, revokedAt: null }, select: { userId: true } }) : [];
  const activeIds = new Set(activeEntitlements.map(item => item.userId));
  const activeMembers = activeIds.size;
  const nonActiveMembers = totalMembers - activeMembers;
  const leftActive = downlineUserIds.filter(id => branchByUser.get(id) === "LEFT" && activeIds.has(id)).length;
  const leftNonActive = leftTotal - leftActive;
  const rightActive = downlineUserIds.filter(id => branchByUser.get(id) === "RIGHT" && activeIds.has(id)).length;
  const rightNonActive = rightTotal - rightActive;

  const referralUrl = referralCode ? `/register?ref=${encodeURIComponent(referralCode)}` : "/register";
  return <AccountDashboard profile={{ ...profile, createdAt: profile.createdAt.toISOString(), emailVerified: profile.emailVerified?.toISOString() ?? null }} referralCode={referralCode} referralUrl={referralUrl} totalReferrals={totalReferrals} referrals={referrals.map(member => ({ ...member, createdAt: member.createdAt.toISOString() }))} totalMembers={totalMembers} leftTotal={leftTotal} rightTotal={rightTotal} activeMembers={activeMembers} nonActiveMembers={nonActiveMembers} leftActive={leftActive} leftNonActive={leftNonActive} rightActive={rightActive} rightNonActive={rightNonActive} />;
}
