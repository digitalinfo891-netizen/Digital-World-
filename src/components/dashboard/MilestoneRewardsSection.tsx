import { prisma } from "@/lib/prisma";

const MILESTONES = [
  { name: "STUDENT", title: "Student", requirement: "Both immediate LEFT and RIGHT positions must have genuine paid members." },
  { name: "MONITOR", title: "Monitor", requirement: "At least 16 paid downline members and 5 complete paid levels." },
  { name: "TEACHER", title: "Teacher", requirement: "At least 32 paid downline members and 6 complete paid levels." },
  { name: "PRINCIPAL", title: "Principal", requirement: "At least 16 qualifying Principal members in your downline." },
] as const;

const COMPONENT_LABELS: Record<string, string> = {
  SPILL_ENTRY: "USDT Reward",
  UPGRADE: "Upgrade Wallet",
  LOAN: "Reward Wallet",
};

export default async function MilestoneRewardsSection({ userId }: { userId: string }) {
  const rewards = await prisma.milestoneReward.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { milestone: true, component: true, amount: true, createdAt: true },
  });

  const rewardsByMilestone = new Map<string, typeof rewards>();
  for (const reward of rewards) {
    const existing = rewardsByMilestone.get(reward.milestone) ?? [];
    existing.push(reward);
    rewardsByMilestone.set(reward.milestone, existing);
  }

  return (
    <section className="mt-8 rounded-2xl border border-orange-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-widest text-orange-600">Binary Network Rewards</p>
        <h2 className="mt-1 text-2xl font-extrabold text-slate-900">Milestone Rewards</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Track your recorded milestone achievements and the rewards credited to your wallets.
          Rewards shown here are based on your actual reward records.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {MILESTONES.map((milestone) => {
          const milestoneRewards = rewardsByMilestone.get(milestone.name) ?? [];
          const earned = milestoneRewards.length > 0;
          const totals = new Map<string, number>();

          for (const reward of milestoneRewards) {
            totals.set(reward.component, (totals.get(reward.component) ?? 0) + Number(reward.amount));
          }

          return (
            <article
              key={milestone.name}
              className={`rounded-xl border p-4 ${earned ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-slate-900">{milestone.title}</h3>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${earned ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"}`}>
                  {earned ? "Reward Recorded" : "Not Yet Earned"}
                </span>
              </div>

              <p className="mt-3 min-h-16 text-xs leading-5 text-slate-600">{milestone.requirement}</p>

              <div className="mt-4 border-t border-slate-200 pt-3">
                {earned ? (
                  <div className="space-y-2">
                    {Array.from(totals.entries()).map(([component, amount]) => (
                      <div key={component} className="flex items-start justify-between gap-2 text-sm">
                        <span className="text-slate-600">{COMPONENT_LABELS[component] ?? component}</span>
                        <span className="font-bold text-slate-900">{amount.toFixed(2)} USDT</span>
                      </div>
                    ))}
                    <p className="pt-2 text-xs text-slate-500">{milestoneRewards.length} reward component(s) recorded</p>
                    <p className="text-xs text-slate-500">
                      Latest: {milestoneRewards[0].createdAt.toLocaleDateString("en-IN")}
                    </p>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No reward record found for this milestone yet.</p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
