
import Link from "next/link";
import {
  ReferralRewardComponent,
  RewardLedgerType,
  RewardRedemptionStatus,
} from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const instant = false;

function statusStyle(status: RewardRedemptionStatus) {
  switch (status) {
    case RewardRedemptionStatus.APPROVED:
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200";
    case RewardRedemptionStatus.FULFILLED:
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200";
    case RewardRedemptionStatus.REJECTED:
      return "bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200";
    default:
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200";
  }
}


export default async function RewardsPage() {
  const user = await requireUser();

  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { demoConvertedAt: true },
  });

  const eligibilityFilter = currentUser?.demoConvertedAt
    ? { createdAt: { gte: currentUser.demoConvertedAt } }
    : {};

  const [
    ledgerBalance,
    creditedPoints,
    referralBonus,
    redemptionDebits,
    pendingPoints,
    pendingCount,
    ledgerHistory,
    redemptions,
    conversionSummary,
    usdtLedgerBalance,
  ] = await Promise.all([
    prisma.rewardLedger.aggregate({
      where: { userId: user.id, ...eligibilityFilter },
      _sum: { points: true },
    }),

    prisma.rewardLedger.aggregate({
      where: { userId: user.id, points: { gt: 0 } },
      _sum: { points: true },
    }),

    prisma.rewardLedger.aggregate({
      where: {
        userId: user.id,
        type: RewardLedgerType.REFERRAL_BONUS,
        ...eligibilityFilter,
      },
      _sum: { points: true },
    }),

    prisma.rewardLedger.aggregate({
      where: {
        userId: user.id,
        type: RewardLedgerType.REDEMPTION,
      },
      _sum: { points: true },
    }),

    prisma.rewardRedemption.aggregate({
      where: {
        userId: user.id,
        status: RewardRedemptionStatus.PENDING,
        ...eligibilityFilter,
      },
      _sum: { points: true },
    }),

    prisma.rewardRedemption.count({
      where: {
        userId: user.id,
        status: RewardRedemptionStatus.PENDING,
        ...eligibilityFilter,
      },
    }),

    prisma.rewardLedger.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        points: true,
        type: true,
        description: true,
        createdAt: true,
        referralLevel: true,
        referralComponent: true,
        referredUserId: true,
      },
    }),

    prisma.rewardRedemption.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: {
        id: true,
        points: true,
        benefit: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
        adminNote: true,
      },
    }),
    prisma.rewardConversion.aggregate({ where: { userId: user.id, status: "COMPLETED" }, _sum: { points: true, usdtAmount: true } }),
    prisma.usdtLedger.aggregate({ where: { userId: user.id }, _sum: { amount: true } }),
  ]);

  const ledgerTotal = ledgerBalance._sum.points ?? 0;
  const reservedPoints = pendingPoints._sum.points ?? 0;
  const availablePoints = Math.max(0, ledgerTotal - reservedPoints);
  const totalCredited = creditedPoints._sum.points ?? 0;
  const referralPoints = referralBonus._sum.points ?? 0;
  const totalRedeemed = Math.abs(redemptionDebits._sum.points ?? 0);
  const totalConvertedPoints = conversionSummary._sum.points ?? 0;
  const totalConvertedUsdt = Number(conversionSummary._sum.usdtAmount ?? 0);
  const currentUsdtBalance = Number(usdtLedgerBalance._sum.amount ?? 0);
  function formatUsdt(value: number) { return value.toFixed(8).replace(/0+$/, "").replace(/\.$/, ""); }

  const levelPoints: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let levels5To111Points = 0;
  let legacyReferralPoints = 0;
  for (const item of ledgerHistory) {
    if (item.type !== RewardLedgerType.REFERRAL_BONUS || item.points <= 0) continue;
    if (item.referralComponent === null || item.referralLevel === null) {
      legacyReferralPoints += item.points;
    } else if (item.referralLevel >= 1 && item.referralLevel <= 4) {
      levelPoints[item.referralLevel] += item.points;
    } else if (item.referralLevel >= 5 && item.referralLevel <= 111) {
      levels5To111Points += item.points;
    }
  }
  const levelWiseReferralTotal = Object.values(levelPoints).reduce((sum, points) => sum + points, 0) + levels5To111Points + legacyReferralPoints;

  return (
    <main className="dw-rewards-wallet min-h-screen w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-7xl space-y-7">

        <header className="overflow-hidden rounded-3xl border border-violet-300/30 bg-gradient-to-br from-indigo-700 via-blue-700 to-violet-700 p-6 text-white shadow-xl sm:p-9">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-100">
            Digital World Rewards Programme
          </p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">
            My Rewards
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
            Track your USDT reward value, review your transactions, and manage
            your redemption requests.
          </p>
          <div className="mt-6">
            <Link
              href="/dashboard/rewards/redeem"
              className="inline-flex items-center rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-900 shadow transition hover:bg-blue-50"
            >
              Redeem USDT Value
            </Link>
          </div>
        </header>

        <section className="space-y-4"><div><h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Rewards Wallet</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Reward conversion value is displayed in USDT.</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"><article className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-800 dark:bg-emerald-950/50"><p className="text-sm font-semibold">Credited Reward USDT Balance</p><p className="mt-2 text-3xl font-extrabold">{formatUsdt(currentUsdtBalance)} USDT</p></article></div></section>


        <section className="grid gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Pending redemption requests
            </p>
            <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
              {pendingCount}
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              {formatUsdt(reservedPoints / 100)} USDT currently reserved
            </p>
          </article>

          <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Reward value before pending requests
            </p>
            <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
              {formatUsdt(ledgerTotal / 100)} USDT
            </p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              USDT-equivalent value of recorded reward transactions; this is not necessarily credited USDT.
            </p>
          </article>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Referral Rewards by Level</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Referral reward values shown in USDT equivalents by level. These are not necessarily credited USDT. Legacy rewards are listed separately because their original level was not recorded.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4].map((level) => (
              <article key={level} className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-800 dark:bg-indigo-950/40">
                <p className="text-sm font-semibold text-indigo-800 dark:text-indigo-200">Level {level}</p>
                <p className="mt-2 text-2xl font-extrabold text-indigo-950 dark:text-white">{formatUsdt(levelPoints[level] / 100)} USDT</p>
              </article>
            ))}
            <article className="rounded-xl border border-violet-200 bg-violet-50 p-4 dark:border-violet-800 dark:bg-violet-950/40">
              <p className="text-sm font-semibold text-violet-800 dark:text-violet-200">Levels 5–111 combined</p>
              <p className="mt-2 text-2xl font-extrabold text-violet-950 dark:text-white">{formatUsdt(levels5To111Points / 100)} USDT</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Legacy referral rewards</p>
              <p className="mt-2 text-2xl font-extrabold text-slate-950 dark:text-white">{formatUsdt(legacyReferralPoints / 100)} USDT</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Legacy reward - original level not recorded</p>
            </article>
            <article className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-800 dark:bg-emerald-950/40">
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">Total Referral USDT Value</p>
              <p className="mt-2 text-2xl font-extrabold text-emerald-950 dark:text-white">{formatUsdt(levelWiseReferralTotal / 100)} USDT</p>
            </article>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Reward Transaction History
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Reward activity shown as USDT-equivalent values. These amounts are not necessarily credited to your USDT wallet.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              Latest {ledgerHistory.length} transactions
            </span>
          </div>

          {ledgerHistory.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-slate-800">
              <p className="font-bold text-slate-800 dark:text-white">
                No reward transactions yet
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Your reward credits and deductions will appear here when
                transactions are recorded.
              </p>
            </div>
          ) : (
            <div className="mt-5 divide-y divide-slate-200 dark:divide-slate-700">
              {ledgerHistory.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {item.description.replace(/\b\d+(?:\.\d+)?\s*points?\b/gi, "USDT-equivalent reward value").replace(/\bpoints?\b/gi, "reward value")}
                    </p>

                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.type === "POINTS_TO_USDT" ? "USDT CONVERSION" : item.type.replaceAll("_", " ")} ·{" "}
                      {item.createdAt.toLocaleDateString("en-IN")}
                    </p>

                    {item.type === RewardLedgerType.REFERRAL_BONUS && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {item.referralLevel !== null && (
                          <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-xs font-semibold text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200">
                            Level {item.referralLevel}
                          </span>
                        )}

                        {item.referralComponent === ReferralRewardComponent.BASE && (
                          <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-900/50 dark:text-blue-200">
                            Base Reward
                          </span>
                        )}

                        {item.referralComponent === ReferralRewardComponent.PAID_BONUS && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                            Paid Bonus
                          </span>
                        )}

                        {item.referralComponent === null && (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Legacy Referral Reward
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <span
                    className={`shrink-0 text-lg font-extrabold ${
                      item.points >= 0
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-red-700 dark:text-red-300"
                    }`}
                  >
                    {item.points > 0 ? "+" : ""}
                    {formatUsdt(Math.abs(item.points) / 100)} USDT
                  </span>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                Redemption Requests
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Follow the status of your requested benefits.
              </p>
            </div>
            <Link
              href="/dashboard/rewards/redeem"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              New Request
            </Link>
          </div>

          {redemptions.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center dark:border-slate-700 dark:bg-slate-800">
              <p className="font-bold text-slate-800 dark:text-white">
                No redemption requests yet
              </p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Your submitted redemption requests will appear here.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {redemptions.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-white">
                        {item.benefit}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Requested: {item.createdAt.toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${statusStyle(item.status)}`}
                    >
                      {item.status.replaceAll("_", " ")}
                    </span>
                  </div>

                  <p className="mt-3 text-lg font-extrabold text-slate-800 dark:text-slate-100">
                    {formatUsdt(item.points / 100)} USDT
                  </p>

                  {item.adminNote && (
                    <p className="mt-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      Administrator note: {item.adminNote}
                    </p>
                  )}

                  {item.reviewedAt && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Reviewed: {item.reviewedAt.toLocaleDateString("en-IN")}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/inviteandearn"
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            Go to Invite &amp; Earn
          </Link>
          <Link
            href="/dashboard"
            className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>

      </div>
    </main>
  );
}
