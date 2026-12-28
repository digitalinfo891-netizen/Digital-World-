
"use client";

import { useEffect, useState } from "react";
import ReferralMemberCard from "./ReferralMemberCard";

type ReferralLevel = {
  level: number;
  count: number;
};

type Member = {
  id: string;
  name: string;
  createdAt: string;
  level: number;
};

type LevelResponse = {
  level: number;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  members: Member[];
};

type LevelData = {
  page: number;
  total: number;
  totalPages: number;
  members: Member[];
  loading: boolean;
  error: string;
};

export default function MyReferralNetwork() {
  const [levels, setLevels] = useState<ReferralLevel[]>([]);
  const [totalMembers, setTotalMembers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedLevel, setExpandedLevel] = useState<number | null>(null);
  const [levelData, setLevelData] = useState<Record<number, LevelData>>({});

  useEffect(() => {
    let cancelled = false;

    async function loadSummary() {
      try {
        const response = await fetch(
          "/api/dashboard/referral-downline",
          { cache: "no-store" },
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load referral network.");
        }

        if (!cancelled) {
          setLevels(result.levels || []);
          setTotalMembers(result.totalMembers || 0);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load referral network.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSummary();

    return () => {
      cancelled = true;
    };
  }, []);

  async function loadLevel(level: number, page: number) {
    setLevelData((previous) => ({
      ...previous,
      [level]: {
        page,
        total: previous[level]?.total || 0,
        totalPages: previous[level]?.totalPages || 0,
        members: previous[level]?.members || [],
        loading: true,
        error: "",
      },
    }));

    try {
      const response = await fetch(
        `/api/dashboard/referral-downline/members?level=${level}&page=${page}`,
        { cache: "no-store" },
      );

      const result = (await response.json()) as LevelResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(result.error || "Unable to load members.");
      }

      setLevelData((previous) => ({
        ...previous,
        [level]: {
          page: result.page,
          total: result.total,
          totalPages: result.totalPages,
          members: result.members,
          loading: false,
          error: "",
        },
      }));
    } catch (err) {
      setLevelData((previous) => ({
        ...previous,
        [level]: {
          page,
          total: previous[level]?.total || 0,
          totalPages: previous[level]?.totalPages || 0,
          members: previous[level]?.members || [],
          loading: false,
          error:
            err instanceof Error ? err.message : "Unable to load members.",
        },
      }));
    }
  }

  function toggleLevel(level: number) {
    if (expandedLevel === level) {
      setExpandedLevel(null);
      return;
    }

    setExpandedLevel(level);

    const existing = levelData[level];

    if (!existing || existing.page !== 1 || existing.error) {
      void loadLevel(level, 1);
    }
  }

  function changePage(level: number, page: number) {
    void loadLevel(level, page);
  }

  return (
    <section className="mt-8 rounded-3xl border border-orange-200 bg-white dark:border-purple-500/30 dark:bg-[#151b2d] p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-orange-600">
            Direct and indirect referrals
          </p>
          <h2 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            My Referral Network
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Explore your referral members across 111 levels.
          </p>
        </div>

        <div className="rounded-2xl border border-orange-200 bg-orange-50 dark:bg-[#202a40] px-5 py-3">
          <p className="text-xs font-semibold text-orange-700 dark:text-pink-300">
            Total Referral Members
          </p>
          <p className="mt-1 text-2xl font-extrabold text-orange-800 dark:text-pink-200">
            {loading ? "..." : totalMembers.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {loading && (
        <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading referral levels...
        </p>
      )}

      {error && (
        <div role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && !error && (
        <div className="mt-6 space-y-3">
          {levels.map((item) => {
            const expanded = expandedLevel === item.level;
            const data = levelData[item.level];

            return (
              <div
                key={item.level}
                className="overflow-hidden rounded-2xl border border-orange-200 dark:border-purple-400/30"
              >
                <button
                  type="button"
                  onClick={() => toggleLevel(item.level)}
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-3 bg-slate-50 px-4 py-4 text-left transition hover:bg-orange-100 dark:bg-[#202a40] dark:hover:bg-[#302044]"
                >
                  <span>
                    <span className="block font-bold text-slate-900 dark:text-white">
                      Level {item.level}
                    </span>
                    <span className="mt-1 block text-xs font-medium text-slate-600 dark:text-slate-200">
                      {item.count.toLocaleString("en-IN")} members
                    </span>
                  </span>

                  <span className="flex items-center gap-3">
                    <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-extrabold text-orange-800 dark:bg-[#51245f] dark:text-[#FFD1F2]">
                      {item.count.toLocaleString("en-IN")}
                    </span>
                    <span className="text-lg font-bold text-slate-600 dark:text-white">
                      {expanded ? "\u2212" : "+"}
                    </span>
                  </span>
                </button>

                {expanded && (
                  <div className="border-t border-orange-200 dark:border-purple-400/30 p-4">
                    {data?.loading && (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        Loading Level {item.level} members...
                      </p>
                    )}

                    {data?.error && (
                      <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                        {data.error}
                        <button
                          type="button"
                          onClick={() => changePage(item.level, data.page)}
                          className="ml-2 font-bold underline"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {!data?.loading && !data?.error && data?.members.length === 0 && (
                      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                        No members found in this level.
                      </p>
                    )}

                    {!data?.loading && data?.members.length > 0 && (
                      <>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                          {data.members.map((member) => (
                            <ReferralMemberCard
                              key={member.id}
                              member={member}
                            />
                          ))}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-orange-100 dark:border-purple-400/20 pt-4">
                          <p className="text-sm text-slate-500 dark:text-slate-400">
                            Page {data.page} of {data.totalPages} ·{" "}
                            {data.total.toLocaleString("en-IN")} members
                          </p>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={data.page <= 1}
                              onClick={() => changePage(item.level, data.page - 1)}
                              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Previous
                            </button>

                            <button
                              type="button"
                              disabled={data.page >= data.totalPages}
                              onClick={() => changePage(item.level, data.page + 1)}
                              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 dark:bg-pink-600 dark:hover:bg-pink-500 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              Next
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
