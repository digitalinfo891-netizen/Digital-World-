import Link from "next/link";
import { randomBytes } from "node:crypto";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ReferralLinkActions from "@/components/dashboard/ReferralLinkActions";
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
    <div className="min-w-0 rounded-xl border border-blue-200/70 bg-gradient-to-br from-white via-blue-50 to-indigo-100 p-4 shadow-md shadow-blue-950/5 transition-colors dark:border-indigo-400/20 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950 dark:shadow-black/20">
      {" "}
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-blue-200/80">
        {" "}
        {label}{" "}
      </p>{" "}
      <p className="mt-2 break-words text-2xl font-extrabold text-slate-900 dark:text-white">
        {" "}
        {value}{" "}
      </p>{" "}
      {detail && (
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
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
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
          {title}
        </h2>{" "}
        {description && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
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
  const statusColor = hasAccess
    ? "border-emerald-300 bg-gradient-to-br from-emerald-50 via-green-50 to-teal-100 text-emerald-950 dark:border-emerald-400/40 dark:from-emerald-950 dark:via-green-950 dark:to-teal-900 dark:text-emerald-100"
    : latestPayment?.status === "UNDER_REVIEW"
      ? "border-amber-300 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-100 text-amber-950 dark:border-amber-400/40 dark:from-amber-950 dark:via-yellow-950 dark:to-orange-900 dark:text-amber-100"
      : latestPayment?.status === "CONFIRMED"
        ? "border-blue-300 bg-gradient-to-br from-blue-50 via-sky-50 to-indigo-100 text-blue-950 dark:border-blue-400/40 dark:from-blue-950 dark:via-sky-950 dark:to-indigo-900 dark:text-blue-100"
        : "border-slate-300 bg-gradient-to-br from-slate-50 via-gray-50 to-slate-100 text-slate-900 dark:border-slate-500/40 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 dark:text-slate-100"; // Binary network calculation: same placement-tree method as /account.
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
  while (frontier.length > 0) {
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
  const activeEntitlements = downlineUserIds.length
    ? await prisma.entitlement.findMany({
        where: { userId: { in: downlineUserIds }, revokedAt: null },
        select: { userId: true },
      })
    : [];
  const activeIds = new Set(activeEntitlements.map((item) => item.userId));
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
      <main className="min-h-screen bg-slate-50 text-slate-900">
        {" "}
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {" "}
          {/* Welcome and account status */}{" "}
          <section className="rounded-2xl bg-gradient-to-r from-blue-950 via-blue-800 to-indigo-700 p-5 !text-white shadow-lg sm:p-7">
            {" "}
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              {" "}
              <div className="min-w-0">
                {" "}
                <p className="text-xs font-bold uppercase tracking-widest !text-blue-200">
                  {" "}
                  Digital World Dashboard{" "}
                </p>{" "}
                <h1 className="mt-2 break-words text-2xl font-extrabold !text-white sm:text-3xl">
                  {" "}
                  Welcome, {user.name}{" "}
                </h1>{" "}
                <p className="mt-2 text-sm !text-blue-100">
                  {" "}
                  Your network, rewards, wallets and learning overview.{" "}
                </p>{" "}
                <p className="mt-3 text-xs !text-blue-200">
                  {" "}
                  {user.email ?? "Email not available"} ·{" "}
                  {user.role.replaceAll("_", " ")}{" "}
                </p>{" "}
              </div>{" "}
              <div className="flex flex-wrap gap-2">
                {" "}
                <Link
                  href="/account"
                  className="rounded-xl border border-white/50 bg-white/10 px-4 py-2 text-sm font-semibold !text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                >
                  {" "}
                  My Account{" "}
                </Link>{" "}
                <Link
                  href="/payment"
                  className="rounded-xl border border-amber-300 bg-gradient-to-r from-amber-300 to-yellow-400 px-4 py-2 text-sm font-extrabold !text-slate-950 shadow-md transition hover:from-amber-200 hover:to-yellow-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                >
                  {" "}
                  Payment & Access{" "}
                </Link>{" "}
              </div>{" "}
            </div>{" "}
          </section>{" "}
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
                detail="Students with active entitlement"
              />{" "}
              <Stat
                label="Non-Active Students"
                value={formatNumber(nonActiveMembers)}
                detail="Students without active entitlement"
              />{" "}
            </div>{" "}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {" "}
              <div className="rounded-2xl border border-blue-200/70 bg-gradient-to-br from-white via-blue-50 to-indigo-100 p-5 shadow-md dark:border-blue-400/20 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950">
                {" "}
                <div className="flex items-center justify-between">
                  {" "}
                  <h3 className="text-base font-extrabold text-blue-900">
                    Left Team
                  </h3>{" "}
                  <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                    {" "}
                    LEFT{" "}
                  </span>{" "}
                </div>{" "}
                <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white dark:text-white">
                  {" "}
                  {formatNumber(leftTotal)}{" "}
                </p>{" "}
                <p className="text-xs text-slate-500">Total students</p>{" "}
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
              <div className="rounded-2xl border border-indigo-200/70 bg-gradient-to-br from-white via-indigo-50 to-violet-100 p-5 shadow-md dark:border-indigo-400/20 dark:from-slate-900 dark:via-indigo-950 dark:to-violet-950">
                {" "}
                <div className="flex items-center justify-between">
                  {" "}
                  <h3 className="text-base font-extrabold text-indigo-900">
                    Right Team
                  </h3>{" "}
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                    {" "}
                    RIGHT{" "}
                  </span>{" "}
                </div>{" "}
                <p className="mt-3 text-3xl font-extrabold text-slate-900 dark:text-white dark:text-white">
                  {" "}
                  {formatNumber(rightTotal)}{" "}
                </p>{" "}
                <p className="text-xs text-slate-500">Total students</p>{" "}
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
                label="Rewarded Referral Members"
                value={formatNumber(successfulReferrals)}
                detail="Distinct referred members with referral bonus entries"
              />{" "}
            </div>{" "}
            <div className="mt-4 rounded-xl border border-blue-200/70 bg-gradient-to-br from-white via-blue-50 to-indigo-100 p-5 shadow-md shadow-blue-950/5 dark:border-indigo-400/20 dark:from-slate-900 dark:via-blue-950 dark:to-indigo-950 dark:shadow-black/20">
              {" "}
              <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-blue-200/80">
                {" "}
                Your Referral Code{" "}
              </p>{" "}
              <p className="mt-1 break-all text-xl font-extrabold tracking-wide text-blue-800 dark:text-blue-200">
                {" "}
                {referralCode ?? "Temporarily unavailable"}{" "}
              </p>{" "}
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-blue-200/80">
                {" "}
                Registration Link{" "}
              </p>{" "}
              <p className="mt-1 break-all rounded-lg border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-3 text-sm text-slate-700 dark:border-blue-400/20 dark:from-slate-800 dark:to-indigo-950 dark:text-slate-100">
                {" "}
                {referralUrl}{" "}
              </p>{" "}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {" "}
                <Link
                  href={referralUrl}
                  className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
                >
                  {" "}
                  Open Registration Link{" "}
                </Link>{" "}
                <ReferralLinkActions referralUrl={referralUrl} />{" "}
                <Link
                  href="/dashboard/inviteandearn"
                  className="text-sm font-bold text-blue-700 hover:underline dark:text-blue-300"
                >
                  {" "}
                  Rewards History{" "}
                </Link>{" "}
              </div>{" "}
            </div>{" "}
          </Section>{" "}
          {/* Rewards */}{" "}
          <Section
            title="Rewards Overview"
            description="Balances and completed conversions recorded in your account."
          >
            {" "}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {" "}
              <Stat
                label="Redeemable Reward Value"
                value={`${formatAmount(availablePoints / 100)} USDT`}
                detail="Available reward value at the standard conversion rate"
              />{" "}
              <Stat
                label="Converted USDT"
                value={`${formatAmount(totalConvertedUsdt)} USDT`}
              />{" "}
              <Stat
                label="USDT Ledger Balance"
                value={`${formatAmount(currentUsdtBalance)} USDT`}
              />{" "}
              <Stat
                label="Reserved USDT"
                value={`${formatAmount(reservedUsdtBalance)} USDT`}
                detail="Pending and approved withdrawals"
              />{" "}
              <Stat
                label="Available USDT"
                value={`${formatAmount(availableUsdtBalance)} USDT`}
                detail="Ledger balance minus reserved withdrawals"
              />{" "}
            </div>{" "}
            <div className="mt-3">
              {" "}
              <Link
                href="/dashboard/inviteandearn"
                className="text-sm font-bold text-blue-700 hover:underline dark:text-blue-300"
              >
                {" "}
                Open Rewards & Conversion Details →{" "}
              </Link>{" "}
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

          {/* Membership and learning */}{" "}
          <Section title="Membership & Learning">
            {" "}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {" "}
              <div className={`rounded-xl border p-4 ${statusColor}`}>
                {" "}
                <p className="text-xs font-bold uppercase tracking-wide">
                  {" "}
                  Membership Status{" "}
                </p>{" "}
                <p className="mt-2 text-lg font-extrabold">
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
                className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-100 px-4 py-2.5 text-sm font-bold text-blue-900 shadow-sm transition hover:from-blue-100 hover:to-indigo-200 dark:border-blue-400/30 dark:from-slate-900 dark:to-indigo-950 dark:text-blue-100 dark:hover:from-blue-950 dark:hover:to-indigo-900"
              >
                {" "}
                My Courses{" "}
              </Link>{" "}
              <Link
                href="/progress"
                className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-100 px-4 py-2.5 text-sm font-bold text-blue-900 shadow-sm transition hover:from-blue-100 hover:to-indigo-200 dark:border-blue-400/30 dark:from-slate-900 dark:to-indigo-950 dark:text-blue-100 dark:hover:from-blue-950 dark:hover:to-indigo-900"
              >
                {" "}
                Learning Progress{" "}
              </Link>{" "}
              <Link
                href="/account"
                className="rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-indigo-100 px-4 py-2.5 text-sm font-bold text-blue-900 shadow-sm transition hover:from-blue-100 hover:to-indigo-200 dark:border-blue-400/30 dark:from-slate-900 dark:to-indigo-950 dark:text-blue-100 dark:hover:from-blue-950 dark:hover:to-indigo-900"
              >
                {" "}
                Account Details{" "}
              </Link>{" "}
            </div>{" "}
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
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {" "}
                        {reward.type === "POINTS_TO_USDT" ? "USDT CONVERSION" : reward.type.replaceAll("_", " ")} ·{" "}
                        {reward.createdAt.toLocaleDateString("en-IN")}{" "}
                      </p>{" "}
                    </div>{" "}
                    <span
                      className={`shrink-0 text-sm font-extrabold ${reward.points >= 0 ? "text-emerald-700" : "text-rose-700"}`}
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
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {" "}
                        Redemption: {redemption.status.replaceAll(
                          "_",
                          " ",
                        )} ·{" "}
                        {redemption.createdAt.toLocaleDateString("en-IN")}{" "}
                      </p>{" "}
                    </div>{" "}
                    <span className="shrink-0 text-sm font-bold text-slate-800 dark:text-slate-100">
                      {" "}
                      {formatAmount(redemption.points / 100)} USDT equivalent{" "}
                    </span>{" "}
                  </div>
                ))}{" "}
              </div>
            )}{" "}
            <Link
              href="/dashboard/activity"
              className="mt-4 inline-block text-sm font-bold text-blue-700 hover:underline dark:text-blue-300"
            >
              {" "}
              View All Activity →{" "}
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
                  className="rounded-xl border border-slate-700 bg-gradient-to-r from-slate-800 to-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-slate-700 hover:to-slate-900"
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
