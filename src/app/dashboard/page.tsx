import Link from "next/link";
import { randomBytes } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ReferralLinkActions from "@/components/dashboard/ReferralLinkActions";
import PrintPdfButton from "@/components/dashboard/PrintPdfButton";
import DashboardShell from "@/components/dashboard/DashboardShell";
export const instant = false;
function formatNumber(value: number) {
  return value.toLocaleString("en-IN");
}
function formatAmount(
  value: number | string | { toString(): string },
  digits = 4,
) {
  return Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: digits,
  });
}
function Stat({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-orange-500 bg-gradient-to-br from-orange-900 via-orange-800 to-amber-700 p-4 !text-white shadow-lg shadow-orange-900/20 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl dark:border-fuchsia-400/40 dark:from-purple-950 dark:via-purple-900 dark:to-pink-900 dark:!text-white dark:shadow-black/30">
      {" "}
      <p className="text-xs font-bold uppercase tracking-wide !text-white">
        {" "}
        {label}{" "}
      </p>{" "}
      <p className="mt-2 break-words text-2xl font-extrabold !text-white">
        {" "}
        {value}{" "}
      </p>{" "}
      {detail && (
        <p className="mt-1 text-xs text-blue-800 dark:text-slate-300">
          {detail}
        </p>
      )}{" "}
    </div>
  );
}
function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-7">
      {" "}
      <div className="mb-3">
        {" "}
        <h2 className="text-lg font-extrabold !text-slate-950 dark:!text-white">
          {title}
        </h2>{" "}
        {description && (
          <p className="mt-1 text-sm !text-slate-800 dark:!text-white/90">
            {description}
          </p>
        )}{" "}
      </div>{" "}
      {children}{" "}
    </section>
  );
}
export default async function DashboardPage() {
  const user = await requireUser();
  const sponsor = await prisma.user.findUnique({ where: { id: user.id }, select: { referrer: { select: { name: true, username: true, email: true, phoneE164: true } } } });
  const sponsorDetails = sponsor?.referrer;
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  const [entitlement, latestPayment] = await Promise.all([
    prisma.entitlement.findUnique({
      where: { userId: user.id },
      select: { revokedAt: true },
    }),
    prisma.payment.findFirst({
      where: { userId: user.id, currency: "INR" },
      orderBy: { createdAt: "desc" },
      select: { status: true, amount: true, currency: true },
    }),
  ]); // Ensure existing accounts also have a unique referral code.
  let referralCode: string | null = null;
  for (let attempt = 0; attempt < 5 && !referralCode; attempt++) {
    const current = await prisma.user.findUnique({
      where: { id: user.id },
      select: { referralCode: true },
    });
    if (current?.referralCode) {
      referralCode = current.referralCode;
      break;
    }
    const candidate = `DR${randomBytes(5).toString("hex").toUpperCase()}`;
    try {
      const updated = await prisma.user.update({
        where: { id: user.id },
        data: { referralCode: candidate },
        select: { referralCode: true },
      });
      referralCode = updated.referralCode;
    } catch {
      // A unique-code collision can be retried.
    }
  }
  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { demoConvertedAt: true },
  });
  const eligibilityFilter = currentUser?.demoConvertedAt
    ? { createdAt: { gte: currentUser.demoConvertedAt } }
    : {};
  const [
    totalReferrals,
    rewardedReferralMembers,
    rewardBalance,
    pendingRewardRedemptions,
    recentRewards,
    recentRedemptions,
    conversionSummary,
    usdtBalance,
    reservedUsdt,
    loanWallets,
    upgradeWallet,
    tourApplicationsCount,
    spillEntryBalance,
    activeEnrollments,
    completedEnrollments,
    totalLessons,
    completedLessons,
  ] = await Promise.all([
    prisma.user.count({ where: { referredById: user.id } }),
    prisma.rewardLedger.findMany({
      where: {
        userId: user.id,
        type: "REFERRAL_BONUS",
        referredUserId: { not: null },
        ...eligibilityFilter,
      },
      distinct: ["referredUserId"],
      select: { referredUserId: true },
    }),
    prisma.rewardLedger.aggregate({
      where: { userId: user.id, ...eligibilityFilter },
      _sum: { points: true },
    }),
    prisma.rewardRedemption.aggregate({
      where: { userId: user.id, status: "PENDING", ...eligibilityFilter },
      _sum: { points: true },
    }),
    prisma.rewardLedger.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        points: true,
        type: true,
        description: true,
        createdAt: true,
      },
    }),
    prisma.rewardRedemption.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        points: true,
        benefit: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.rewardConversion.aggregate({
      where: { userId: user.id, status: "COMPLETED" },
      _sum: { points: true, usdtAmount: true },
    }),
    prisma.usdtLedger.aggregate({
      where: { userId: user.id, ...eligibilityFilter },
      _sum: { amount: true },
    }),
    prisma.usdtWithdrawal.aggregate({
      where: {
        userId: user.id,
        status: { in: ["PENDING", "APPROVED"] },
        ...eligibilityFilter,
      },
      _sum: { amount: true },
    }),
    prisma.loanWallet.findMany({
      where: { userId: user.id },
      orderBy: { asset: "asc" },
      select: { asset: true, balance: true },
    }),
    prisma.upgradeWallet.findUnique({
      where: { userId: user.id },
      select: { balance: true },
    }),
    prisma.tourApplication.count({ where: { userId: user.id } }),
    prisma.usdtLedger.aggregate({
      where: { userId: user.id, type: "MILESTONE_SPILL_ENTRY", milestoneRewardId: { not: null } },
      _sum: { amount: true },
    }),
    prisma.courseEnrollment.count({
      where: { userId: user.id, status: "ACTIVE", revokedAt: null },
    }),
    prisma.courseEnrollment.count({
      where: { userId: user.id, status: "COMPLETED", revokedAt: null },
    }),
    prisma.lessonProgress.count({ where: { userId: user.id } }),
    prisma.lessonProgress.count({
      where: { userId: user.id, completedAt: { not: null } },
    }),
  ]);
  const successfulReferrals = rewardedReferralMembers.length;
  const availablePoints = Math.max(0, Number(rewardBalance._sum.points ?? 0) - Number(pendingRewardRedemptions._sum.points ?? 0));
  const totalConvertedPoints = conversionSummary._sum.points ?? 0;
  const totalConvertedUsdt = conversionSummary._sum.usdtAmount ?? 0;
  const currentUsdtBalance = usdtBalance._sum.amount ?? 0;
  const reservedUsdtBalance = reservedUsdt._sum.amount ?? 0;
  const availableUsdtBalance =
    Number(currentUsdtBalance) - Number(reservedUsdtBalance);
  const referralUrl = referralCode
    ? `/register?ref=${encodeURIComponent(referralCode)}`
    : "/register";
  const hasAccess = Boolean(entitlement && !entitlement.revokedAt);
  const paymentStatus = hasAccess
    ? "Lifetime access active"
    : latestPayment
      ? latestPayment.status.replaceAll("_", " ")
      : "No payment started";
  const statusColor = "min-w-0 rounded-xl border border-orange-500 bg-gradient-to-br from-orange-900 via-orange-800 to-amber-700 shadow-lg shadow-orange-900/20 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl dark:border-fuchsia-400/40 dark:from-purple-950 dark:via-purple-900 dark:to-pink-900 dark:shadow-black/30"; // Binary network calculation: same placement-tree method as /account.
  const root = await prisma.binaryPlacement.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  const visited = new Set<string>();
  const branchByPlacement = new Map<string, "LEFT" | "RIGHT">();
  const branchByUser = new Map<string, "LEFT" | "RIGHT">();
  let frontier = root ? [root.id] : [];
  if (root) visited.add(root.id);
  let totalMembers = 0;
  let leftTotal = 0;
  let rightTotal = 0;
  const canViewAllLevels =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  let currentLevel = 0;

  while (
    frontier.length > 0 &&
    (canViewAllLevels || currentLevel < 111)
  ) {
    currentLevel++;
    const children = await prisma.binaryPlacement.findMany({
      where: { parentId: { in: frontier } },
      select: { id: true, userId: true, parentId: true, position: true },
    });
    const next: string[] = [];
    for (const placement of children) {
      if (visited.has(placement.id)) continue;
      visited.add(placement.id);
      next.push(placement.id);
      const branch =
        placement.parentId === root?.id
          ? placement.position
          : placement.parentId
            ? branchByPlacement.get(placement.parentId)
            : undefined;
      if (branch !== "LEFT" && branch !== "RIGHT") continue;
      branchByPlacement.set(placement.id, branch);
      branchByUser.set(placement.userId, branch);
      totalMembers++;
      if (branch === "LEFT") leftTotal++;
      else rightTotal++;
    }
    frontier = next;
  }
  const downlineUserIds = [...branchByUser.keys()];
  const [activeEntitlements, creditActivations] = downlineUserIds.length
    ? await Promise.all([
        prisma.entitlement.findMany({
          where: { userId: { in: downlineUserIds }, revokedAt: null },
          select: { userId: true },
        }),
        prisma.creditActivation.findMany({
          where: { userId: { in: downlineUserIds } },
          select: { userId: true },
        }),
      ])
    : [[], []];
  // Network-active means either an active entitlement or a Credit Activation.
  // This classification does not grant course access or create an entitlement.
  const activeIds = new Set([
    ...activeEntitlements.map((item) => item.userId),
    ...creditActivations.map((item) => item.userId),
  ]);
  const activeMembers = activeIds.size;
  const nonActiveMembers = totalMembers - activeMembers;
  const leftActive = downlineUserIds.filter(
    (id) => branchByUser.get(id) === "LEFT" && activeIds.has(id),
  ).length;
  const leftNonActive = leftTotal - leftActive;
  const rightActive = downlineUserIds.filter(
    (id) => branchByUser.get(id) === "RIGHT" && activeIds.has(id),
  ).length;
  const rightNonActive = rightTotal - rightActive;
  const walletAssets = ["INR", "USDT", "SMO", "SST", "SMM"] as const;
  const walletBalances = walletAssets.map((asset) => ({
    asset,
    balance: loanWallets.find((wallet) => wallet.asset === asset)?.balance ?? 0,
  }));
  const lessonCompletion =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
  return (
    <DashboardShell
      userName={user.name}
      userEmail={user.email ?? ""}
      role={user.role}
      isAdmin={isAdmin}
    >
      {" "}
      <main className="dw-dashboard-main min-h-screen text-slate-900">
        {" "}
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {" "}
          {/* Welcome and account status */}{" "}
          <section className="rounded-2xl bg-gradient-to-r from-orange-950 via-orange-800 to-amber-700 p-4 !text-white shadow-lg sm:p-5 dark:from-purple-950 dark:via-purple-900 dark:to-pink-900">
            {" "}
            <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
  <div className="min-w-0 flex-1">
    <p className="text-xs font-bold uppercase tracking-widest !text-white">Digital World Dashboard</p>
    <h1 className="mt-2 break-words text-2xl font-extrabold !text-white sm:text-3xl">Welcome, {user.name}</h1>
    <p className="mt-2 text-sm !text-white">Your network, rewards, wallets and learning overview.</p>
    <p className="mt-3 text-xs !text-white/90">{user.email ?? "Email not available"} Â· {user.role.replaceAll("_", " ")}</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <Link href="/account" className="rounded-xl border border-white/50 bg-white/10 px-4 py-2 text-sm font-semibold !text-white transition hover:bg-white/20">My Account</Link>
      <Link href="/payment" className="rounded-xl border border-amber-300 bg-gradient-to-r from-orange-800 to-amber-700 px-4 py-2 text-sm font-extrabold !text-white shadow-md transition hover:from-orange-900 hover:to-amber-800 dark:from-purple-700 dark:to-pink-600">Payment & Access</Link>
      <PrintPdfButton label="Download Dashboard PDF" />
    </div>
  </div>
  <div className="inline-flex w-full max-w-sm shrink-0 flex-col rounded-xl border border-white/25 bg-black/15 px-3 py-2 text-xs !text-white [&_*]:!text-white md:mt-1 md:w-[280px]">
    <span className="mb-1 font-bold">Sponsor Details</span>
    {sponsorDetails ? (
      <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <span>Name</span><span className="truncate font-semibold">{sponsorDetails.name || "-"}</span>
        <span>ID</span><span className="truncate font-semibold">{sponsorDetails.username || "-"}</span>
        <span>Email</span><span className="truncate font-semibold">{sponsorDetails.email || "-"}</span>
        <span>Mobile</span><span className="truncate font-semibold">{sponsorDetails.phoneE164 || "-"}</span>
      </div>
    ) : <span>No sponsor assigned</span>}
  </div>
</div>
          </section>{" "}
          {/* Membership and learning */}{" "}
          <Section title="Membership & Learning">
            {" "}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {" "}
              <div className={`rounded-xl border p-4 ${statusColor}`}>
                {" "}
                <p className="text-xs font-bold uppercase tracking-wide" style={{color: hasAccess ? "#39FF14" : "#FF1744", textShadow: hasAccess ? "0 0 8px rgba(57,255,20,0.7)" : "0 0 8px rgba(255,23,68,0.7)"}}>
                  {" "}
                  Membership Status{" "}
                </p>{" "}
                <p className="mt-2 text-lg font-extrabold" style={{color: hasAccess ? "#39FF14" : "#FF1744", textShadow: hasAccess ? "0 0 10px rgba(57,255,20,0.8)" : "0 0 10px rgba(255,23,68,0.8)"}}>
                  {paymentStatus}
                </p>{" "}
                <Link
                  href="/payment"
                  className="mt-3 inline-block text-sm font-bold underline"
                >
                  {" "}
                  View Payment Details{" "}
                </Link>{" "}
              </div>{" "}
              <Stat
                label="Active Enrollments"
                value={formatNumber(activeEnrollments)}
              />{" "}
              <Stat
                label="Completed Enrollments"
                value={formatNumber(completedEnrollments)}
              />{" "}
              <Stat
                label="Lessons Completed"
                value={`${formatNumber(completedLessons)} / ${formatNumber(totalLessons)}`}
                detail={`${lessonCompletion}% completion`}
              />{" "}
            </div>{" "}
            <div className="mt-4 flex flex-wrap gap-3">
              {" "}
              <Link
                href="/courses"
                className="rounded-xl border border-orange-500 bg-gradient-to-r from-orange-900 to-amber-700 px-4 py-2.5 text-sm font-bold !text-white shadow-sm transition hover:from-orange-950 hover:to-amber-800 dark:border-fuchsia-400/30 dark:from-purple-800 dark:to-pink-800 dark:!text-white dark:hover:from-purple-700 dark:hover:to-pink-700"
              >
                {" "}
                My Courses{" "}
              </Link>{" "}
              <Link
                href="/progress"
                className="rounded-xl border border-orange-500 bg-gradient-to-r from-orange-900 to-amber-700 px-4 py-2.5 text-sm font-bold !text-white shadow-sm transition hover:from-orange-950 hover:to-amber-800 dark:border-fuchsia-400/30 dark:from-purple-800 dark:to-pink-800 dark:!text-white dark:hover:from-purple-700 dark:hover:to-pink-700"
              >
                {" "}
                Learning Progress{" "}
              </Link>{" "}
              <Link
                href="/account"
                className="rounded-xl border border-orange-500 bg-gradient-to-r from-orange-900 to-amber-700 px-4 py-2.5 text-sm font-bold !text-white shadow-sm transition hover:from-orange-950 hover:to-amber-800 dark:border-fuchsia-400/30 dark:from-purple-800 dark:to-pink-800 dark:!text-white dark:hover:from-purple-700 dark:hover:to-pink-700"
              >
                {" "}
                Account Details{" "}
              </Link>{" "}
            </div>{" "}
          </Section>{" "}
          {/* Network overview */}{" "}
          <Section
            title="My Student Network"
            description="Your complete downline, split by active and non-active student status."
          >
            {" "}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {" "}
              <Stat
                label="Total Students"
                value={formatNumber(totalMembers)}
              />{" "}
              <Stat
                label="Active Students"
                value={formatNumber(activeMembers)}
                detail="Active entitlement or Credit Activation"
              />{" "}
              <Stat
                label="Non-Active Students"
                value={formatNumber(nonActiveMembers)}
                detail="No active entitlement or Credit Activation"
              />{" "}
            </div>{" "}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {" "}
              <div className="rounded-2xl border border-blue-300/50 bg-gradient-to-br from-blue-900 via-blue-800 to-cyan-900 p-5 text-white team-gradient-panel shadow-xl shadow-blue-950/20 dark:border-blue-400/30 dark:from-slate-950 dark:via-blue-950 dark:to-cyan-950">
                {" "}
                <div className="flex items-center justify-between">
                  {" "}
                  <h3 className="text-base font-extrabold text-white">
                    Left Team
                  </h3>{" "}
                  <span className="rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-bold text-white">
                    {" "}
                    LEFT{" "}
                  </span>{" "}
                </div>{" "}
                <p className="mt-3 text-3xl font-extrabold text-white">
                  {" "}
                  {formatNumber(leftTotal)}{" "}
                </p>{" "}
                <p className="text-xs text-white/75">Total students</p>{" "}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {" "}
                  <div className="rounded-lg border border-emerald-200 bg-gradient-to-br from-emerald-50 to-green-100 p-3 dark:border-emerald-400/30 dark:from-emerald-950 dark:to-green-900">
                    {" "}
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      Active
                    </p>{" "}
                    <p className="mt-1 text-xl font-extrabold text-emerald-900 dark:text-emerald-100">
                      {" "}
                      {formatNumber(leftActive)}{" "}
                    </p>{" "}
                  </div>{" "}
                  <div className="rounded-lg border border-rose-200 bg-gradient-to-br from-rose-50 to-red-100 p-3 dark:border-rose-400/30 dark:from-rose-950 dark:to-red-900">
                    {" "}
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      Non-Active
                    </p>{" "}
                    <p className="mt-1 text-xl font-extrabold text-rose-900 dark:text-rose-100">
                      {" "}
                      {formatNumber(leftNonActive)}{" "}
                    </p>{" "}
                  </div>{" "}
                </div>{" "}
              </div>{" "}
              <div className="rounded-2xl border border-violet-300/50 bg-gradient-to-br from-indigo-900 via-violet-900 to-purple-950 p-5 text-white team-gradient-panel shadow-xl shadow-indigo-950/20 dark:border-violet-400/30 dark:from-slate-950 dark:via-indigo-950 dark:to-purple-950">
                {" "}
                <div className="flex items-center justify-between">
                  {" "}
                  <h3 className="text-base font-extrabold text-white">
                    Right Team
                  </h3>{" "}
                  <span className="rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-bold text-white">
                    {" "}
                    RIGHT{" "}
                  </span>{" "}
                </div>{" "}
                <p className="mt-3 text-3xl font-extrabold text-white">
                  {" "}
                  {formatNumber(rightTotal)}{" "}
                </p>{" "}
                <p className="text-xs text-white/75">Total students</p>{" "}
                <div className="mt-4 grid grid-cols-2 gap-3">
                  {" "}
                  <div className="rounded-lg border border-emerald-200 bg-gradient-to-br from-emerald-50 to-green-100 p-3 dark:border-emerald-400/30 dark:from-emerald-950 dark:to-green-900">
                    {" "}
                    <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      Active
                    </p>{" "}
                    <p className="mt-1 text-xl font-extrabold text-emerald-900 dark:text-emerald-100">
                      {" "}
                      {formatNumber(rightActive)}{" "}
                    </p>{" "}
                  </div>{" "}
                  <div className="rounded-lg border border-rose-200 bg-gradient-to-br from-rose-50 to-red-100 p-3 dark:border-rose-400/30 dark:from-rose-950 dark:to-red-900">
                    {" "}
                    <p className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      Non-Active
                    </p>{" "}
                    <p className="mt-1 text-xl font-extrabold text-rose-900 dark:text-rose-100">
                      {" "}
                      {formatNumber(rightNonActive)}{" "}
                    </p>{" "}
                  </div>{" "}
                </div>{" "}
              </div>{" "}
            </div>{" "}
          </Section>{" "}
          {/* Referral overview */}{" "}
          <Section title="Referral Overview">
            {" "}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {" "}
              <Stat
                label="Direct Referrals"
                value={formatNumber(totalReferrals)}
              />{" "}
              <Stat
                label="Rewarded Referrals"
                value={formatNumber(successfulReferrals)}
                detail="Distinct referred members with referral bonus entries"
              />{" "}
            </div>{" "}
            <div className="mt-4 rounded-xl border border-purple-300/50 bg-gradient-to-br from-purple-900 via-violet-900 to-indigo-950 p-5 text-white referral-gradient-panel shadow-xl shadow-purple-950/25 dark:border-purple-400/30 dark:from-slate-950 dark:via-purple-950 dark:to-indigo-950">
              {" "}
              <p className="text-xs font-bold uppercase tracking-wide text-white/80">
                {" "}
                Your Referral Code{" "}
              </p>{" "}
              <p className="mt-1 break-all text-xl font-extrabold tracking-wide text-white">
                {" "}
                {referralCode ?? "Temporarily unavailable"}{" "}
              </p>{" "}
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-white/80">
                {" "}
                Registration Link{" "}
              </p>{" "}
              <p className="mt-1 break-all rounded-lg border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-3 text-sm text-white dark:border-blue-400/20 dark:from-slate-800 dark:to-indigo-950 dark:text-white">
                {" "}
                {referralUrl}{" "}
              </p>{" "}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {" "}
                <Link
                  href={referralUrl}
                  className="dw-open-registration-link rounded-lg px-4 py-2.5 text-sm font-bold transition"
                >
                  {" "}
                  Open Registration Link{" "}
                </Link>{" "}
                <ReferralLinkActions referralUrl={referralUrl} />{" "}
                <Link
                  href="/dashboard/inviteandearn"
                  className="text-sm font-bold text-white hover:underline dark:text-white"
                >
                  {" "}
                  Rewards History{" "}
                </Link>{" "}
              </div>{" "}
            </div>{" "}
          </Section>{" "}
          {/* Wallet Summary */}
          <Section
            title="My Wallets"
            description="Available wallet balances displayed in USDT."
          >
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat
                label="Reward"
                value={`${formatAmount(availableUsdtBalance, 4)} USDT`}
                detail="Available Reward USDT after reserved withdrawals"
              />

              <Stat
                label="Tour"
                value="Not configured"
                detail="Tour USDT wallet is not currently available"
              />

              <Stat
                label="Upgrade"
                value={`${formatAmount(upgradeWallet?.balance ?? 0, 4)} USDT`}
                detail="Available Upgrade Wallet balance"
              />

              <Stat
                label="AI Community"
                value="Not configured"
                detail="AI Community USDT wallet is not currently available"
              />

              <Stat
                label="Spill Entry"
                value={`${formatAmount(spillEntryBalance._sum.amount ?? 0, 4)} USDT`}
                detail="Included in Reward balance - reference only"
              />

              <Stat
                label="Credit"
                value={`${formatAmount(walletBalances.find((wallet) => wallet.asset === "USDT")?.balance ?? 0, 4)} USDT`}
                detail="Credit USDT wallet balance only"
              />
            </div>
          </Section>{" "}

          {/* Recent activity */}{" "}
          <Section title="Recent Activity">
            {" "}
            {recentRewards.length === 0 && recentRedemptions.length === 0 ? (
              <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-100 p-5 text-sm text-slate-700 dark:border-indigo-400/30 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950 dark:text-slate-300">
                {" "}
                No reward activity yet. Your reward and redemption activity will
                appear here.{" "}
              </div>
            ) : (
              <div className="space-y-3">
                {" "}
                {recentRewards.map((reward) => (
                  <div
                    key={reward.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-blue-200/70 bg-gradient-to-r from-white via-blue-50 to-indigo-100 p-4 shadow-sm dark:border-indigo-400/25 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950"
                  >
                    {" "}
                    <div className="min-w-0">
                      {" "}
                      <p className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {" "}
                        {reward.description.replace(/\b\d+(?:\.\d+)?\s*points?\b/gi, "USDT-equivalent reward value").replace(/\bpoints?\b/gi, "reward value")}{" "}
                      </p>{" "}
                      <p className="mt-1 text-xs text-blue-800 dark:text-slate-300">
                        {" "}
                        {reward.type === "POINTS_TO_USDT" ? "USDT CONVERSION" : reward.type.replaceAll("_", " ")} Â·{" "}
                        {reward.createdAt.toLocaleDateString("en-IN")}{" "}
                      </p>{" "}
                    </div>{" "}
                    <span
                      className={`shrink-0 text-sm font-extrabold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]`}
                    >
                      {" "}
                      {reward.points > 0 ? "+" : ""}{" "}
                      {formatAmount(Math.abs(reward.points) / 100)} USDT equivalent{" "}
                    </span>{" "}
                  </div>
                ))}{" "}
                {recentRedemptions.map((redemption) => (
                  <div
                    key={redemption.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-blue-200/70 bg-gradient-to-r from-white via-blue-50 to-indigo-100 p-4 shadow-sm dark:border-indigo-400/25 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950"
                  >
                    {" "}
                    <div className="min-w-0">
                      {" "}
                      <p className="break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {" "}
                        {redemption.benefit}{" "}
                      </p>{" "}
                      <p className="mt-1 text-xs text-blue-800 dark:text-slate-300">
                        {" "}
                        Redemption: {redemption.status.replaceAll(
                          "_",
                          " ",
                        )} Â·{" "}
                        {redemption.createdAt.toLocaleDateString("en-IN")}{" "}
                      </p>{" "}
                    </div>{" "}
                    <span className="shrink-0 text-sm font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
                      {" "}
                      {formatAmount(redemption.points / 100)} USDT equivalent{" "}
                    </span>{" "}
                  </div>
                ))}{" "}
              </div>
            )}{" "}
            <Link
              href="/dashboard/activity"
              className="mt-4 inline-block text-sm font-bold text-white hover:underline dark:text-white"
            >
              {" "}
              View All Activity â†’{" "}
            </Link>{" "}
          </Section>{" "}
          {/* Admin access */}{" "}
          {isAdmin && (
            <Section title="Administration">
              {" "}
              <div className="flex flex-wrap gap-3 rounded-xl border border-blue-200/70 bg-gradient-to-r from-white via-blue-50 to-indigo-100 p-4 shadow-md dark:border-indigo-400/25 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950">
                {" "}
                <Link
                  href="/admin"
                  className="dw-admin-dashboard-button rounded-xl border px-4 py-2.5 text-sm font-bold shadow-sm transition"
                >
                  {" "}
                  Admin Dashboard{" "}
                </Link>{" "}
                <Link
                  href="/admin/payments"
                  className="rounded-xl border border-blue-300 bg-gradient-to-r from-blue-50 to-indigo-100 px-4 py-2.5 text-sm font-bold text-blue-950 shadow-sm transition hover:from-blue-100 hover:to-indigo-200 dark:border-blue-400/40 dark:from-slate-800 dark:to-indigo-950 dark:text-blue-100 dark:hover:from-blue-900 dark:hover:to-indigo-900"
                >
                  {" "}
                  Review Payments{" "}
                </Link>{" "}
              </div>{" "}
            </Section>
          )}{" "}
          <footer className="py-8 text-center text-xs text-slate-400">
            {" "}
            DIGITAL WORLD | Your learning journey, network and rewards in one
            place.{" "}
          </footer>{" "}
        </div>{" "}
      </main>{" "}
    </DashboardShell>
  );
}
