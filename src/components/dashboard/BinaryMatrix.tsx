
"use client";

import { useMemo, useState } from "react";

export type BinaryMatrixMember = {
  id: string;
  name: string;
  createdAt: string;
  matrixIndex: number | null;
  path: string;
};

export type BinaryMatrixLevel = {
  level: number;
  capacity: number;
  members: BinaryMatrixMember[];
  activeMembers: number;
  inactiveMembers: number;
  paymentReceived: { currency: string; amount: string }[];
};

const PAGE_SIZE = 128;

function formatPaymentTotals(payments: BinaryMatrixLevel["paymentReceived"]) {
  if (payments.length === 0) return "No payment";
  return payments.map(({ currency, amount }) => {
    const value = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Number(amount));
    return currency === "INR" ? `INR ${value}` : `${value} ${currency}`;
  }).join(" / ");
}

function MatrixLevel({ data }: { data: BinaryMatrixLevel }) {
  const [page, setPage] = useState(0);

  const memberMap = useMemo(
    () =>
      new Map(
        data.members
          .filter((member) => member.matrixIndex !== null)
          .map((member) => [member.matrixIndex as number, member]),
      ),
    [data.members],
  );

  const pageCount = Math.ceil(data.capacity / PAGE_SIZE);
  const start = page * PAGE_SIZE;
  const end = Math.min(start + PAGE_SIZE, data.capacity);

  const slots = Array.from(
    { length: end - start },
    (_, index) => start + index,
  );

  const leftCount = data.members.filter(
    (member) => member.path.startsWith("0"),
  ).length;

  const rightCount = data.members.filter(
    (member) => member.path.startsWith("1"),
  ).length;

  return (
    <details
      className="group overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm dark:border-blue-800 dark:bg-slate-900"
      open={data.level === 1}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-3 bg-gradient-to-r from-blue-50 to-sky-100 px-4 py-4 hover:from-blue-100 hover:to-sky-100 dark:from-blue-950 dark:to-slate-800 dark:hover:from-blue-900 dark:hover:to-slate-800 sm:px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 font-extrabold text-white shadow-sm dark:bg-blue-500 dark:text-white">
          {data.level}
        </span>

        <span className="flex-1 text-sm font-extrabold uppercase tracking-wide text-blue-900 dark:text-blue-100">
          Level {data.level} Matrix
        </span>

        <span className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-bold sm:text-xs">
          <span className="binary-matrix-status-active font-bold text-green-700 dark:text-green-300">Active: {data.activeMembers}</span>
          <span className="text-slate-500 dark:text-slate-400">|</span>
          <span className="binary-matrix-status-inactive font-bold text-red-700 dark:text-red-300">Inactive: {data.inactiveMembers}</span>
          <span className="text-slate-500 dark:text-slate-400">|</span>
          <span className="binary-matrix-status-payment font-bold text-purple-700 dark:text-purple-300">Payment: {formatPaymentTotals(data.paymentReceived)}</span>
        </span>
        <span className="rounded-full border border-blue-200 bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900 dark:border-blue-700 dark:bg-blue-900/60 dark:text-blue-100">
          {data.members.length} / {data.capacity} occupied
        </span>

        <span className="text-sm font-bold text-blue-700 dark:text-blue-300">
          {"\u25BC"}
        </span>
      </summary>

      <div className="border-t border-blue-100 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/70 sm:p-5">
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 dark:border-blue-800 dark:bg-blue-950/50">
            <p className="text-xs font-bold text-blue-700 dark:text-blue-300">LEFT SIDE</p>
            <p className="mt-1 text-xl font-extrabold text-blue-900 dark:text-blue-100">
              {leftCount}
            </p>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-800 dark:bg-sky-950/50">
            <p className="text-xs font-bold text-sky-700 dark:text-sky-300">RIGHT SIDE</p>
            <p className="mt-1 text-xl font-extrabold text-sky-900 dark:text-sky-100">
              {rightCount}
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            Matrix positions {start + 1}–{end}
          </p>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Page {page + 1} of {Math.max(pageCount, 1)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {slots.map((slot) => {
            const member = memberMap.get(slot);

            return (
              <div
                key={slot}
                style={{ gridColumn: slot < data.capacity / 2 ? 1 : 2, gridRow: slot < data.capacity / 2 ? slot - start + 1 : slot - Math.max(start, data.capacity / 2) + 1 }}
                className={`min-h-24 min-w-0 rounded-xl border p-2 ${
                  member
                    ? "border-blue-300 bg-white shadow-sm dark:border-blue-700 dark:bg-slate-800"
                    : "border-dashed border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800/80"
                }`}
              >
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  POSITION #{slot + 1}
                </p>

                {member ? (
                  <>
                    <p className="mt-2 break-words text-xs font-extrabold text-blue-900 dark:text-blue-100">
                      {member.name || "Unnamed member"}
                    </p>

                    <p className="mt-1 break-all text-[10px] text-slate-600 dark:text-slate-300">
                      {member.path.replace(/0/g, "L").replace(/1/g, "R")}
                    </p>

                    <p className="mt-1 text-[10px] font-bold text-green-700 dark:text-green-300">
                      OCCUPIED
                    </p>
                  </>
                ) : (
                  <p className="mt-5 text-center text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    VACANT
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {pageCount > 1 && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-xs text-slate-500 dark:text-slate-400">
              {start + 1}–{end} of {data.capacity}
            </span>

            <button
              type="button"
              disabled={page >= pageCount - 1}
              onClick={() =>
                setPage((value) => Math.min(pageCount - 1, value + 1))
              }
              className="rounded-lg border border-blue-600 bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 dark:border-blue-500 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Matrix paths use L for LEFT and R for RIGHT from your account root.
          Vacant positions are not database placements.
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
        <span className="rounded-lg border border-dashed border-slate-300 bg-slate-100 dark:border-slate-600 dark:bg-slate-800/80 px-3 py-2 text-slate-600">
          Vacant position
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
