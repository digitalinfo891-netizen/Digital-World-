
import ReferralMemberCard from "@/components/dashboard/BinaryMemberCard";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const instant = false;

type BinaryDownlineMember = {
  id: string;
  name: string;
  createdAt: Date;
  level: number;
  position: "LEFT" | "RIGHT" | null;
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

  const referralCode = currentUser?.referralCode ?? null;

  // --------------------------------------------------
  // ACTUAL BINARY PLACEMENT TREE
  // --------------------------------------------------

  const downlineMembers: BinaryDownlineMember[] = [];

  const rootPlacement = await prisma.binaryPlacement.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  const visitedPlacementIds = new Set<string>();

  let frontierPlacementIds = rootPlacement
    ? [rootPlacement.id]
    : [];

  if (rootPlacement) {
    visitedPlacementIds.add(rootPlacement.id);
  }

  // Traverse all available binary placement levels.
  for (
    let level = 1;
    frontierPlacementIds.length > 0;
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
      if (visitedPlacementIds.has(placement.id)) {
        continue;
      }

      visitedPlacementIds.add(placement.id);
      nextFrontier.push(placement.id);

      downlineMembers.push({
        id: placement.user.id,
        name: placement.user.name,
        createdAt: placement.user.createdAt,
        level,
        position: placement.position,
      });
    }

    frontierPlacementIds = nextFrontier;
  }

  const downlineLevels = Array.from(
    new Set(downlineMembers.map((member) => member.level)),
  ).sort((a, b) => a - b);

  // --------------------------------------------------
  // REFERRAL REWARD STATISTICS
  // Preserved separately from binary placement.
  // --------------------------------------------------

  const [totalReferrals, successfulReferrals] = await Promise.all([
    prisma.user.count({
      where: {
        referredById: user.id,
      },
    }),

    prisma.rewardLedger.count({
      where: {
        userId: user.id,
        type: "REFERRAL_BONUS",
        ...(currentUser?.demoConvertedAt ? { createdAt: { gte: currentUser.demoConvertedAt } } : {}),
      },
    }),
  ]);

  const binaryCapacity = (level: number) => 2 ** level;

  return (
    <main className="dw-referral-page mx-auto min-h-screen max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* PAGE HEADER */}
      <header className="mt-6 rounded-3xl bg-gradient-to-br from-emerald-900 via-emerald-700 to-teal-700 p-6 text-white shadow-lg sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-100">
          Digital World Referral Programme
        </p>

        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">
          Binary Referral Network
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-6 text-emerald-50 sm:text-base">
          View your binary placement network, twelve downline levels,
          and separate referral reward progress.
        </p>
      </header>

      {/* BINARY NETWORK */}
      <section className="mt-8 rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
              Binary placement network
            </p>

            <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
              My Binary Placement Tree
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              View members placed beneath your account through actual
              LEFT and RIGHT binary positions. Each member can have
              a maximum of two direct binary children.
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

        {/* SUMMARY CARDS */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">
              Direct referrals
            </p>

            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {totalReferrals}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm text-slate-600">
              Binary levels occupied
            </p>

            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {downlineLevels.length}
            </p>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm text-amber-800">
              Successful rewarded referrals
            </p>

            <p className="mt-1 text-2xl font-extrabold text-amber-900">
              {Math.min(successfulReferrals, 3)} / 3
            </p>
          </div>
        </div>

        {/* ROOT ACCOUNT */}
        <div className="mt-7 flex justify-center">
          <div className="w-full max-w-xs rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-4 text-center shadow-sm">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 text-lg font-bold text-white">
              Y
            </div>

            <p className="mt-2 font-extrabold text-emerald-950">
              Your Binary Tree Root
            </p>

            <p className="mt-1 break-all text-xs text-emerald-800">
              {referralCode ?? "Referral code unavailable"}
            </p>
          </div>
        </div>

        {/* BINARY LEVELS */}
        <div className="mt-7 space-y-5">
          {downlineLevels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="font-bold text-slate-800">
                Your binary downline starts here
              </p>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                No binary placements are currently recorded beneath
                your account.
              </p>
            </div>
          ) : (
            downlineLevels.map((level) => {
              const membersAtLevel = downlineMembers.filter(
                (member) => member.level === level,
              );

              const leftMembers = membersAtLevel.filter(
                (member) => member.position === "LEFT",
              );

              const rightMembers = membersAtLevel.filter(
                (member) => member.position === "RIGHT",
              );

              return (
                <details
                  key={level}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-emerald-300"
                  open={level === 1}
                >
                  {/* LEVEL HEADER */}
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 transition hover:bg-emerald-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500 sm:px-5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-sm font-extrabold text-emerald-800">
                      {level}
                    </span>

                    <span className="flex-1 text-sm font-extrabold uppercase tracking-wide text-slate-700">
                      Level {level}
                    </span>

                    <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      {membersAtLevel.length} / {binaryCapacity(level)} members
                    </span>

                    <span
                      aria-hidden="true"
                      className="text-lg font-bold text-emerald-700 transition-transform group-open:rotate-180"
                    >
                      <span className="block h-2.5 w-2.5 rotate-45 border-b-2 border-r-2 border-current" />
                    </span>
                  </summary>

                  {/* LEFT AND RIGHT BRANCHES */}
                  <div className="border-t border-slate-100 bg-slate-50/60 p-3 sm:p-4">
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

                      {/* LEFT BRANCH */}
                      <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3 sm:p-4">
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="font-extrabold text-blue-800">
                            LEFT BRANCH
                          </h3>

                          <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800">
                            {leftMembers.length} members
                          </span>
                        </div>

                        <div className="space-y-3">
                          {leftMembers.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-blue-200 p-5 text-center text-sm text-slate-500">
                              No LEFT members at this level.
                            </p>
                          ) : (
                            leftMembers.map((member) => (
                              <ReferralMemberCard
                                key={member.id}
                                member={member}
                              />
                            ))
                          )}
                        </div>
                      </section>

                      {/* RIGHT BRANCH */}
                      <section className="rounded-2xl border border-purple-200 bg-purple-50/50 p-3 sm:p-4">
                        <div className="mb-4 flex items-center justify-between">
                          <h3 className="font-extrabold text-purple-800">
                            RIGHT BRANCH
                          </h3>

                          <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800">
                            {rightMembers.length} members
                          </span>
                        </div>

                        <div className="space-y-3">
                          {rightMembers.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-purple-200 p-5 text-center text-sm text-slate-500">
                              No RIGHT members at this level.
                            </p>
                          ) : (
                            rightMembers.map((member) => (
                              <ReferralMemberCard
                                key={member.id}
                                member={member}
                              />
                            ))
                          )}
                        </div>
                      </section>

                    </div>
                  </div>
                </details>
              );
            })
          )}
        </div>

        {/* REWARD INFORMATION */}
        <p className="mt-5 text-xs leading-5 text-slate-500">
          Binary placement and referral rewards are separate systems.
          Only eligible 190 INR payments confirmed by an administrator
          qualify for referral rewards. The reward limit applies to your
          own successful referrals, not the total number of members in
          your binary downline.
        </p>
      </section>
    </main>
  );
}
