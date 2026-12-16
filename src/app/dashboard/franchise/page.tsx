
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

type Student = {
  id: string;
  placementId: string;
  parentPlacementId: string | null;
  username: string | null;
  name: string;
  isActive: boolean;
  mustChangePassword: boolean;
  termsAccepted: boolean;
  setupCompleted: boolean;
  createdAt: string;
  position: string | null;
  depth: number;
  level: number;
  parentUsername: string | null;
  parentName: string | null;
};

type LevelSummary = {
  level: number;
  total: number;
  active: number;
  inactive: number;
  pendingSetup: number;
};

type ClassData = {
  totalStudents: number;
  activeStudents: number;
  inactiveStudents: number;
  pendingSetup: number;
  completedSetup: number;
  totalLevels: number;
};

type ApiResponse = {
  ok: boolean;
  error?: string;
  summary: ClassData;
  levels: LevelSummary[];
  students: Student[];
};

const initialSummary: ClassData = {
  totalStudents: 0,
  activeStudents: 0,
  inactiveStudents: 0,
  pendingSetup: 0,
  completedSetup: 0,
  totalLevels: 0,
};

const cardClass =
  "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900";

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StatusBadge({
  children,
  variant,
}: {
  children: React.ReactNode;
  variant: "green" | "red" | "amber" | "blue" | "gray";
}) {
  const styles = {
    green:
      "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
    red: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    gray: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${styles[variant]}`}
    >
      {children}
    </span>
  );
}

function StatCard({
  title,
  value,
  description,
  color,
}: {
  title: string;
  value: number;
  description: string;
  color: string;
}) {
  return (
    <div className={cardClass}>
      <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
        {title}
      </p>
      <p className={`mt-3 text-3xl font-bold ${color}`}>
        {value.toLocaleString("en-IN")}
      </p>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
        {description}
      </p>
    </div>
  );
}

export default function MyClassesPage() {
  const [data, setData] = useState<ClassData>(initialSummary);
  const [levels, setLevels] = useState<LevelSummary[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadClasses = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const response = await fetch("/api/dashboard/franchise/classes", {
        method: "GET",
        cache: "no-store",
      });

      const result = (await response.json()) as ApiResponse;

      if (!response.ok || !result.ok) {
        throw new Error(
          result.error || "Unable to load your class details.",
        );
      }

      setData(result.summary);
      setLevels(result.levels);
      setStudents(result.students);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading your classes.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadClasses();
  }, [loadClasses]);

  const filteredStudents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return students.filter((student) => {
      const matchesLevel =
        selectedLevel === "all" ||
        student.level.toString() === selectedLevel;

      const matchesSearch =
        !query ||
        (student.username || "").toLowerCase().includes(query) ||
        student.name.toLowerCase().includes(query) ||
        (student.parentUsername || "").toLowerCase().includes(query);

      return matchesLevel && matchesSearch;
    });
  }, [students, search, selectedLevel]);

  const groupedStudents = useMemo(() => {
    const groups = new Map<number, Student[]>();

    for (const student of filteredStudents) {
      const group = groups.get(student.level) || [];
      group.push(student);
      groups.set(student.level, group);
    }

    return Array.from(groups.entries()).sort(
      (a, b) => a[0] - b[0],
    );
  }, [filteredStudents]);

  return (
    <main className="min-h-screen w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-600 dark:text-indigo-400">
              Digital World · Education Network
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">
              My Classes
            </h1>

            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Manage your Book a Class students, monitor their account
              status and track their first-login setup.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void loadClasses(true)}
              disabled={loading || refreshing}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>

            <Link
              href="/dashboard/franchise/buy"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              + Book a Class
            </Link>
          </div>
        </header>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
            <p className="font-semibold">Unable to load My Classes</p>
            <p className="mt-1">{error}</p>
            <button
              type="button"
              onClick={() => void loadClasses(true)}
              className="mt-3 font-semibold underline"
            >
              Try again
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Students"
            value={data.totalStudents}
            description="Book a Class-created accounts"
            color="text-indigo-600 dark:text-indigo-400"
          />

          <StatCard
            title="Active Students"
            value={data.activeStudents}
            description="Currently active accounts"
            color="text-green-600 dark:text-green-400"
          />

          <StatCard
            title="Inactive Students"
            value={data.inactiveStudents}
            description="Currently inactive accounts"
            color="text-red-600 dark:text-red-400"
          />

          <StatCard
            title="Pending First Login"
            value={data.pendingSetup}
            description="Password change or terms acceptance pending"
            color="text-amber-600 dark:text-amber-400"
          />
        </section>

        <section className={cardClass}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                First Login Setup
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Students must change their temporary password and accept
                the terms before accessing the dashboard.
              </p>
            </div>

            <StatusBadge
              variant={data.pendingSetup > 0 ? "amber" : "green"}
            >
              {data.pendingSetup > 0
                ? `${data.pendingSetup} Pending`
                : "All Completed"}
            </StatusBadge>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Completed Setup
              </p>
              <p className="mt-2 text-2xl font-bold text-green-600 dark:text-green-400">
                {data.completedSetup}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Pending Setup
              </p>
              <p className="mt-2 text-2xl font-bold text-amber-600 dark:text-amber-400">
                {data.pendingSetup}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Class Levels
              </p>
              <p className="mt-2 text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                {data.totalLevels}
              </p>
            </div>
          </div>
        </section>

        <section className={cardClass}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Class Level Overview
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Student distribution across your binary class levels.
              </p>
            </div>
          </div>

          {loading ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading level details...
            </p>
          ) : levels.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No class levels available yet.
            </p>
          ) : (
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {levels.map((level) => (
                <button
                  type="button"
                  key={level.level}
                  onClick={() =>
                    setSelectedLevel(
                      selectedLevel === level.level.toString()
                        ? "all"
                        : level.level.toString(),
                    )
                  }
                  className={`rounded-xl border p-4 text-left transition ${
                    selectedLevel === level.level.toString()
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30"
                      : "border-slate-200 bg-slate-50 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Level {level.level}
                    </span>
                    <span className="text-xl font-bold text-indigo-600 dark:text-indigo-400">
                      {level.total}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs">
                    <span className="text-green-600 dark:text-green-400">
                      Active: {level.active}
                    </span>
                    <span className="text-red-600 dark:text-red-400">
                      Inactive: {level.inactive}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      Pending: {level.pendingSetup}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className={cardClass}>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                My Class Students
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Only students created through Book a Class are listed here.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search username or name..."
                className="min-w-0 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 sm:w-64 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              />

              <select
                value={selectedLevel}
                onChange={(event) => setSelectedLevel(event.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-800 dark:text-white"
              >
                <option value="all">All Levels</option>
                {levels.map((level) => (
                  <option key={level.level} value={level.level.toString()}>
                    Level {level.level}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Showing {filteredStudents.length} of {students.length} students
            </p>

            {(search || selectedLevel !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSelectedLevel("all");
                }}
                className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Clear filters
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading your students...
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="rounded-xl bg-slate-50 px-5 py-12 text-center dark:bg-slate-800">
              <h3 className="font-semibold text-slate-900 dark:text-white">
                {students.length === 0
                  ? "No class students yet"
                  : "No matching students found"}
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {students.length === 0
                  ? "Book a Class to create your student accounts. Your students will appear here automatically."
                  : "Try changing your search or level filter."}
              </p>

              {students.length === 0 && (
                <Link
                  href="/dashboard/franchise/buy"
                  className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Book Your First Class
                </Link>
              )}
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {groupedStudents.map(([level, members]) => (
                <div key={level}>
                  <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700">
                    <h3 className="font-bold text-slate-900 dark:text-white">
                      Level {level}
                    </h3>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {members.length} students
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    {members.map((student) => (
                      <article
                        key={student.id}
                        className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="break-all font-bold text-slate-900 dark:text-white">
                              {student.username || "Username unavailable"}
                            </p>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                              {student.name}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <StatusBadge
                              variant={student.isActive ? "green" : "red"}
                            >
                              {student.isActive ? "Active" : "Inactive"}
                            </StatusBadge>

                            <StatusBadge
                              variant={
                                student.setupCompleted ? "blue" : "amber"
                              }
                            >
                              {student.setupCompleted
                                ? "Setup Complete"
                                : "Setup Pending"}
                            </StatusBadge>
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Binary Position
                            </p>
                            <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                              {student.position || "Not assigned"}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Class Level
                            </p>
                            <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                              Level {student.level}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Immediate Upline
                            </p>
                            <p className="mt-1 break-all font-semibold text-slate-800 dark:text-slate-200">
                              {student.parentUsername || "—"}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Created On
                            </p>
                            <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                              {formatDate(student.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-700">
                          <div className="flex flex-wrap gap-2 text-xs">
                            <StatusBadge
                              variant={
                                student.mustChangePassword ? "amber" : "green"
                              }
                            >
                              {student.mustChangePassword
                                ? "Password Change Pending"
                                : "Password Changed"}
                            </StatusBadge>

                            <StatusBadge
                              variant={
                                student.termsAccepted ? "green" : "amber"
                              }
                            >
                              {student.termsAccepted
                                ? "Terms Accepted"
                                : "Terms Pending"}
                            </StatusBadge>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          My Classes displays accounts created through the Book a Class
          facility. Normal registrations are not included. Student account
          and first-login statuses are refreshed from the database.
        </footer>
      </div>
    </main>
  );
}
