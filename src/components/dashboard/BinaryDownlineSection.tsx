
import BinaryMemberCard from "@/components/dashboard/BinaryMemberCard";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type BinaryDownlineMember = {
  id: string;
  name: string;
  createdAt: Date;
  level: number;
  position: "LEFT" | "RIGHT" | null;
};

export default async function BinaryDownlineSection() {
  const user = await requireUser();

  const downlineMembers: BinaryDownlineMember[] = [];

  // Find the current user's binary root placement.
  const rootPlacement = await prisma.binaryPlacement.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });

  // Traverse the actual binary placement tree.
  const visitedPlacementIds = new Set<string>();
  let frontierPlacementIds = rootPlacement
    ? [rootPlacement.id]
    : [];

  if (rootPlacement) {
    visitedPlacementIds.add(rootPlacement.id);
  }

  for (
    let level = 1;
    frontierPlacementIds.length > 0;
    level++
  ) {
    const children = await prisma.binaryPlacement.findMany({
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

    for (const placement of children) {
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

  const leftTotal = downlineMembers.filter(
    (member) => member.position === "LEFT",
  ).length;

  const rightTotal = downlineMembers.filter(
    (member) => member.position === "RIGHT",
  ).length;

  const binaryCapacity = (level: number) => 2 ** level;

  return (
    <section className="mt-8 rounded-2xl border border-indigo-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-7">

      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-indigo-700 dark:text-indigo-300">
            My placement network
          </p>

          <h2 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            My Matrix
          </h2>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
            View your actual LEFT and RIGHT placements
            across all available levels.
          </p>
        </div>

        <div className="rounded-xl bg-indigo-50 px-4 py-3 dark:bg-indigo-950">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
            Total downline
          </p>

          <p className="mt-1 text-2xl font-extrabold text-indigo-900 dark:text-indigo-200">
            {downlineMembers.length}
          </p>
        </div>
      </div>

      {/* SUMMARY CARDS */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Levels occupied
          </p>

          <p className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
            {downlineLevels.length}
          </p>
        </div>

        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950">
          <p className="text-sm text-blue-700 dark:text-blue-300">
            LEFT placements
          </p>

          <p className="mt-1 text-2xl font-extrabold text-blue-900 dark:text-blue-200">
            {leftTotal}
          </p>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50 p-4 dark:border-purple-900 dark:bg-purple-950">
          <p className="text-sm text-purple-700 dark:text-purple-300">
            RIGHT placements
          </p>

          <p className="mt-1 text-2xl font-extrabold text-purple-900 dark:text-purple-200">
            {rightTotal}
          </p>
        </div>

      </div>

      {/* ROOT ACCOUNT */}
      <div className="mt-7 flex justify-center">
        <div className="w-full max-w-xs rounded-2xl border-2 border-indigo-300 bg-indigo-50 p-4 dark:border-indigo-700 dark:bg-indigo-950 text-center shadow-sm">

          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-indigo-700 text-lg font-bold text-white">
            Y
          </div>

          <p className="mt-2 font-extrabold text-indigo-100">
            Your Tree Root
          </p>

          <p className="mt-1 text-xs text-indigo-800 dark:text-indigo-300">
            Placement account
          </p>

        </div>
      </div>

      {/* BINARY LEVELS */}
      <div className="mt-7 space-y-5">

        {downlineLevels.length === 0 ? (

          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 dark:border-slate-700 dark:bg-slate-800 text-center">

            <p className="font-bold text-slate-800 dark:text-slate-100">
              No placements yet
            </p>

            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Members will appear here when valid LEFT or RIGHT
              placements are recorded beneath your account.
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
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900"
                open={level === 1}
              >

                {/* LEVEL HEADER */}
                <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-4 transition hover:bg-indigo-50/70 dark:hover:bg-slate-800 sm:px-5">

                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-sm font-extrabold text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200">
                    {level}
                  </span>

                  <span className="flex-1 text-sm font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-100">
                    Level {level}
                  </span>

                  <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                    {membersAtLevel.length} / {binaryCapacity(level)} members
                  </span>

                  <span className="text-lg font-bold text-indigo-700 transition-transform dark:text-indigo-300 group-open:rotate-180">
                    v
                  </span>

                </summary>

                {/* LEFT AND RIGHT BRANCHES */}
                <div className="border-t border-slate-100 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800 sm:p-4">

                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

                    {/* LEFT BRANCH */}
                    <section className="rounded-2xl border border-blue-200 bg-blue-50/50 p-3 dark:border-blue-900 dark:bg-blue-950/40 sm:p-4">

                      <div className="mb-4 flex items-center justify-between">

                        <h3 className="font-extrabold text-blue-800 dark:text-blue-200">
                          LEFT BRANCH
                        </h3>

                        <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-900 dark:text-blue-200 dark:text-blue-200">
                          {leftMembers.length} members
                        </span>

                      </div>

                      <div className="space-y-3">

                        {leftMembers.length === 0 ? (

                          <p className="rounded-xl border border-dashed border-blue-200 p-5 text-center text-sm text-slate-500 dark:border-blue-800 dark:text-slate-300">
                            No LEFT members at this level.
                          </p>

                        ) : (

                          leftMembers.map((member) => (
                            <BinaryMemberCard
                              key={member.id}
                              member={member}
                            />
                          ))

                        )}

                      </div>

                    </section>

                    {/* RIGHT BRANCH */}
                    <section className="rounded-2xl border border-purple-200 bg-purple-50/50 p-3 dark:border-purple-900 dark:bg-purple-950/40 sm:p-4">

                      <div className="mb-4 flex items-center justify-between">

                        <h3 className="font-extrabold text-purple-800 dark:text-purple-200">
                          RIGHT BRANCH
                        </h3>

                        <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-800 dark:bg-purple-900 dark:text-purple-200 dark:text-purple-200">
                          {rightMembers.length} members
                        </span>

                      </div>

                      <div className="space-y-3">

                        {rightMembers.length === 0 ? (

                          <p className="rounded-xl border border-dashed border-purple-200 p-5 text-center text-sm text-slate-500 dark:border-purple-800 dark:text-slate-300">
                            No RIGHT members at this level.
                          </p>

                        ) : (

                          rightMembers.map((member) => (
                            <BinaryMemberCard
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

      <p className="mt-5 text-xs leading-5 text-slate-500">
        Placement is separate from referral relationships
        and referral rewards.
      </p>

    </section>
  );
}