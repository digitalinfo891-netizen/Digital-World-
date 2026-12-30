
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import BinaryDownlineSection from "@/components/dashboard/BinaryDownlineSection";
import ReferralSharePanel from "@/components/dashboard/ReferralSharePanel";
import MyReferralNetwork from "@/components/dashboard/MyReferralNetwork";
import MilestoneRewardsSection from "@/components/dashboard/MilestoneRewardsSection";
import PrintPdfButton from "@/components/dashboard/PrintPdfButton";

export const instant = false;

export default async function RewardsPage() {
  const user = await requireUser();

  const currentUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      referralCode: true,
      demoConvertedAt: true,
    },
  });

  const [totalReferrals, rewardedReferralMembers] =
    await Promise.all([
      prisma.user.count({
        where: { referredById: user.id },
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

  const successfulReferrals = rewardedReferralMembers.length;
  const referralCode = currentUser?.referralCode ?? null;

  return (
    <main className="dw-referral-page mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="no-print mb-4 flex justify-end"><PrintPdfButton label="Download Invite & Earn PDF" /></div>
      <header className="mt-6 rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-700 p-6 text-white shadow-lg sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-100">
          Digital World Referral Programme
        </p>

        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">
          Invite &amp; Earn
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
          Share your referral code, invite new members, explore your
          111-level referral network, and view your separate binary
          placement network.
        </p>
      </header>

      <section className="mt-8 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="text-sm font-semibold text-emerald-800">
              Your referral code
            </p>
            <p className="mt-2 break-all text-xl font-extrabold text-emerald-950">
              {referralCode ?? "Unavailable"}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">
              Direct referrals
            </p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              {totalReferrals}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-800">
              Rewarded downline members
            </p>
            <p className="mt-2 text-2xl font-extrabold text-amber-900">
              {successfulReferrals}
            </p>
          </div>
        </div>

        <ReferralSharePanel referralCode={referralCode} />

        <p className="mt-5 text-xs leading-5 text-slate-500">
          Registration and reward eligibility are separate. Only eligible
          190 INR payments confirmed by an administrator qualify for
          referral rewards across eligible levels of your referral network.
        </p>
      </section>

      <MyReferralNetwork />

      <MilestoneRewardsSection userId={user.id} />

      <section className="mt-8">
        <h2 className="mb-4 text-xl font-extrabold text-slate-900">
          Binary Placement Network
        </h2>
        <p className="mb-4 text-sm text-slate-600">
          This network displays binary placement positions, independently
          of your referral relationships.
        </p>
        <BinaryDownlineSection />
      </section>
    </main>
  );
}

