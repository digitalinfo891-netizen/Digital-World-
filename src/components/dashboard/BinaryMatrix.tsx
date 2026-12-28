
"use client";

import { useMemo, useState } from "react";

export type BinaryMatrixMember = {
  id: string;
  name: string;
  createdAt: string;
  matrixIndex: number | null;
  path: string;
  isActive: boolean;
  isDemo?: boolean;
}

export type BinaryMatrixLevel = {
  level: number;
  capacity: number;
  members: BinaryMatrixMember[];
  activeMembers: number;
  inactiveMembers: number;
  paymentReceived: { currency: string; amount: string }[];
  simulationTarget?: number;
}

const PAGE_SIZE = 128;

function formatPaymentTotals(payments: BinaryMatrixLevel["paymentReceived"]) {
  if (payments.length === 0) return "No payment";

  return payments
    .map(({ currency, amount }) => {
      const value = new Intl.NumberFormat("en-IN", {
        maximumFractionDigits: 2,
      }).format(Number(amount));

      return currency === "INR" ? `INR ${value}` : `${value} ${currency}`;
    })
    .join(" / ");
}

function MatrixLevel({ data }: { data: BinaryMatrixLevel }) {
  const [page, setPage] = useState(0);

  const { leftMembers, rightMembers, leftCount, rightCount, leftDemoCount, rightDemoCount } = useMemo(() => {
    const occupied = new Set(data.members.map(m => m.matrixIndex).filter((i): i is number => i !== null && i >= 0 && i < data.capacity));
    const demos: BinaryMatrixMember[] = [];
    const target = Math.max(0, data.simulationTarget ?? 0);
    let sequence = 0;
    for (let index = 0; index < data.capacity && sequence < target; index++) {
      if (occupied.has(index)) continue;
      sequence++;
      const path = index.toString(2).padStart(data.level, "0");
      demos.push({ id: `DEMO-L${data.level}-${String(sequence).padStart(4, "0")}`, name: `DEMO MEMBER ${String(sequence).padStart(4, "0")}`, createdAt: "", matrixIndex: index, path, isActive: false, isDemo: true });
    }
    const sort = (a: BinaryMatrixMember, b: BinaryMatrixMember) => (a.matrixIndex ?? Number.MAX_SAFE_INTEGER) - (b.matrixIndex ?? Number.MAX_SAFE_INTEGER);
    const realLeft = data.members.filter(m => m.path.startsWith("0"));
    const realRight = data.members.filter(m => m.path.startsWith("1"));
    const demoLeft = demos.filter(m => m.path.startsWith("0"));
    const demoRight = demos.filter(m => m.path.startsWith("1"));
    return { leftMembers: [...realLeft, ...demoLeft].sort(sort), rightMembers: [...realRight, ...demoRight].sort(sort), leftCount: realLeft.length, rightCount: realRight.length, leftDemoCount: demoLeft.length, rightDemoCount: demoRight.length };
  }, [data]);
  const pageCount = Math.max(1, Math.ceil(leftMembers.length / PAGE_SIZE), Math.ceil(rightMembers.length / PAGE_SIZE));
  const leftPageMembers = leftMembers.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );

  const rightPageMembers = rightMembers.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );

  const positionStart = page * PAGE_SIZE + 1;
  const positionEnd = page * PAGE_SIZE + PAGE_SIZE;

  const MemberCard = ({
    member,
    side,
    position,
  }: {
    member: BinaryMatrixMember;
    side: "LEFT" | "RIGHT";
    position: number;
  }) => (
    <div
      key={member.id}
      className={`min-h-24 min-w-0 rounded-xl border bg-white p-3 shadow-sm dark:bg-slate-800 ${
        side === "LEFT"
          ? "border-blue-300 dark:border-blue-700"
          : "border-sky-300 dark:border-sky-700"
      }`}
    >
      <p
        className={`text-[10px] font-bold ${
          side === "LEFT"
            ? "text-blue-700 dark:text-blue-300"
            : "text-sky-700 dark:text-sky-300"
        }`}
      >
        {side} - POSITION #{position}
      </p>

      <p className="mt-2 break-words text-xs font-extrabold text-slate-900 dark:text-slate-100">
        {member.name || "Unnamed member"}
      </p>

      <p
        className={`mt-2 text-[10px] font-extrabold ${
          member.isActive
            ? "text-green-700 dark:text-green-300"
            : "text-red-700 dark:text-red-300"
        }`}
      >
        {member.isDemo ? "DEMO MEMBER - SIMULATION ONLY" : member.isActive ? "ACTIVE" : "INACTIVE"}
      </p>
    </div>
  );

  return (
    <details
      className="group overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm dark:border-blue-800 dark:bg-slate-900"
      open={data.level === 1 || (data.simulationTarget ?? 0) > 0}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-3 bg-gradient-to-r from-blue-50 to-sky-100 px-4 py-4 hover:from-blue-100 hover:to-sky-100 dark:from-blue-950 dark:to-slate-800 dark:hover:from-blue-900 dark:hover:to-slate-800 sm:px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 font-extrabold text-white shadow-sm dark:bg-blue-500">
          {data.level}
        </span>

        <span className="flex-1 text-sm font-extrabold uppercase tracking-wide text-blue-900 dark:text-blue-100">
          Level {data.level} Matrix
        </span>

        <span className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-bold sm:text-xs">
          <span className="binary-matrix-status-active text-green-700 dark:text-green-300">
            Active: {data.activeMembers}
          </span>
          <span className="text-slate-500">|</span>
          <span className="binary-matrix-status-inactive text-red-700 dark:text-red-300">
            Inactive: {data.inactiveMembers}
          </span>
          <span className="text-slate-500">|</span>
          <span className="binary-matrix-status-payment text-purple-700 dark:text-purple-300">
            Payment: {formatPaymentTotals(data.paymentReceived)}
          </span>
        </span>

        <span className="binary-matrix-occupied-count rounded-full border px-3 py-1 text-xs font-extrabold">
          {leftMembers.length + rightMembers.length} / {data.capacity} occupied
        </span>

        <span className="text-sm font-bold text-blue-700 dark:text-blue-300">
          {"\u25BC"}
        </span>
      </summary>

      <div className="border-t border-blue-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/70 sm:p-5">
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950/50">
            <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
              LEFT SIDE
            </p>
            <p className="mt-1 text-xl font-extrabold text-blue-900 dark:text-blue-100">
              {leftMembers.length} members
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-800 dark:bg-sky-950/50">
            <p className="text-xs font-bold text-sky-700 dark:text-sky-300">
              RIGHT SIDE
            </p>
            <p className="mt-1 text-xl font-extrabold text-sky-900 dark:text-sky-100">
              {rightMembers.length} members
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Positions {positionStart}-{positionEnd} (up to 128 members per side)
          </p>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Page {page + 1} of {pageCount}
          </p>
        </div>

        <div className="grid grid-cols-2 items-start gap-2">
          <div className="space-y-2">
            {leftPageMembers.map((member, index) => (
              <MemberCard
                key={member.id}
                member={member}
                side="LEFT"
                position={page * PAGE_SIZE + index + 1}
              />
            ))}
          </div>

          <div className="space-y-2">
            {rightPageMembers.map((member, index) => (
              <MemberCard
                key={member.id}
                member={member}
                side="RIGHT"
                position={page * PAGE_SIZE + index + 1}
              />
            ))}
          </div>
        </div>

        {leftMembers.length === 0 && rightMembers.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-slate-700">
            No members are recorded at this level.
          </p>
        )}

        {pageCount > 1 && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-800 dark:text-slate-200"
            >
              Previous
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              Up to 128 members per side
            </span>

            <button
              type="button"
              disabled={page >= pageCount - 1}
              onClick={() =>
                setPage((value) => Math.min(pageCount - 1, value + 1))
              }
              className="rounded-lg border border-blue-600 bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          SIMULATION — NOT REAL MEMBERS. DEMO MEMBER cards fill vacant LEFT/RIGHT positions for visual preview only. They do not create database records or affect real member counts, activation status, payments, rewards, or wallet totals.
        </p>
      </div>
    </details>
  );
}

export default function BinaryMatrix({
  levels,
}: {
  levels: BinaryMatrixLevel[];
}) {
  const unmapped = levels.flatMap((level) =>
    level.members
      .filter((member) => member.matrixIndex === null)
      .map((member) => ({ ...member, level: level.level })),
  );

  return (
    <div className="mt-7 space-y-5">
      <div className="flex flex-wrap gap-3 text-xs font-semibold">
        <span className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-blue-800 dark:border-blue-700 dark:bg-blue-950/60 dark:text-blue-200">
          Occupied position
        </span>
        <span className="rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-green-800 dark:border-green-700 dark:bg-green-950/60 dark:text-green-200">
          Active member
        </span>
        <span className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-800 dark:border-red-700 dark:bg-red-950/60 dark:text-red-200">
          Inactive member
        </span>
      </div>

      {levels.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-700 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
          No placements are currently recorded beneath your account.
        </div>
      ) : (
        levels.map((level) => (
          <MatrixLevel key={level.level} data={level} />
        ))
      )}

      {unmapped.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
          <h3 className="font-bold text-amber-900">
            Members with missing LEFT/RIGHT position
          </h3>

          <p className="mt-1 text-sm text-amber-800">
            {unmapped.length} placements cannot be assigned a reliable matrix
            position. Their database records have not been changed.
          </p>

          <ul className="mt-3 space-y-1 text-xs text-amber-900">
            {unmapped.slice(0, 20).map((member) => (
              <li key={member.id}>
                Level {member.level}: {member.name} ({member.id})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

