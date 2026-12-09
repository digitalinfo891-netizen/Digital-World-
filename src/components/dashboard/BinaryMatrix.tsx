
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
      className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      open={data.level === 1}
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-4 hover:bg-emerald-50 sm:px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 font-extrabold text-emerald-800">
          {data.level}
        </span>

        <span className="flex-1 text-sm font-extrabold uppercase tracking-wide text-slate-700">
          Level {data.level} Binary Matrix
        </span>

        <span className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto whitespace-nowrap text-[11px] font-bold sm:text-xs">
          <span style={{ color: "#047857", fontWeight: 700 }}>Active: {data.activeMembers}</span>
          <span className="text-slate-400">|</span>
          <span style={{ color: "#be123c", fontWeight: 700 }}>Inactive: {data.inactiveMembers}</span>
          <span className="text-slate-400">|</span>
          <span style={{ color: "#1d4ed8", fontWeight: 700 }}>Payment: {formatPaymentTotals(data.paymentReceived)}</span>
        </span>
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
          {data.members.length} / {data.capacity} occupied
        </span>

        <span className="text-sm font-bold text-emerald-700">
          {"\u25BC"}
        </span>
      </summary>

      <div className="border-t border-slate-100 bg-slate-50 p-3 sm:p-5">
        <div className="mb-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
            <p className="text-xs font-bold text-blue-700">LEFT SIDE</p>
            <p className="mt-1 text-xl font-extrabold text-blue-900">
              {leftCount}
            </p>
          </div>

          <div className="rounded-xl border border-purple-200 bg-purple-50 p-3">
            <p className="text-xs font-bold text-purple-700">RIGHT SIDE</p>
            <p className="mt-1 text-xl font-extrabold text-purple-900">
              {rightCount}
            </p>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-slate-700">
            Matrix positions {start + 1}–{end}
          </p>

          <p className="text-xs text-slate-500">
            Page {page + 1} of {Math.max(pageCount, 1)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {slots.map((slot) => {
            const member = memberMap.get(slot);

            return (
              <div
                key={slot}
                className={`min-h-24 min-w-0 rounded-xl border p-2 ${
                  member
                    ? "border-emerald-300 bg-white shadow-sm"
                    : "border-dashed border-slate-300 bg-slate-100"
                }`}
              >
                <p className="text-[10px] font-bold text-slate-400">
                  POSITION #{slot + 1}
                </p>

                {member ? (
                  <>
                    <p className="mt-2 break-words text-xs font-extrabold text-emerald-900">
                      {member.name || "Unnamed member"}
                    </p>

                    <p className="mt-1 break-all text-[10px] text-slate-500">
                      {member.path.replace(/0/g, "L").replace(/1/g, "R")}
                    </p>

                    <p className="mt-1 text-[10px] font-bold text-emerald-700">
                      OCCUPIED
                    </p>
                  </>
                ) : (
                  <p className="mt-5 text-center text-[10px] font-semibold text-slate-400">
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
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-xs text-slate-500">
              {start + 1}–{end} of {data.capacity}
            </span>

            <button
              type="button"
              disabled={page >= pageCount - 1}
              onClick={() =>
                setPage((value) => Math.min(pageCount - 1, value + 1))
              }
              className="rounded-lg border border-emerald-600 bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}

        <p className="mt-4 text-xs text-slate-500">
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
        <span className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-emerald-800">
          Occupied position
        </span>
        <span className="rounded-lg border border-dashed border-slate-300 bg-slate-100 px-3 py-2 text-slate-600">
          Vacant position
        </span>
      </div>

      {levels.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-600">
          No binary placements are currently recorded beneath your account.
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
