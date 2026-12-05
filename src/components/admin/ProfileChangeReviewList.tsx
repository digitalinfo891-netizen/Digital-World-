
"use client";

import { useEffect, useState } from "react";

type ChangeRequest = {
  id: string;
  userId: string;
  section: "PROFILE" | "WALLET" | "BANK";
  status: string;
  createdAt: string;
  member: {
    name: string | null;
    email: string | null;
    phoneE164: string | null;
    postalCode: string | null;
  };
  current: Record<string, string | null>;
  proposed: Record<string, string | null>;
};

const fieldLabels: Record<string, string> = {
  name: "Full Name",
  postalCode: "Postal Code",
  network: "Network",
  address: "USDT Wallet Address",
  accountHolderName: "Account Holder",
  bankName: "Bank Name",
  ifscCode: "IFSC Code",
  branchName: "Branch",
  accountType: "Account Type",
  accountLast4: "Account Number (Last 4 Digits)",
};

function displayValue(value: string | null | undefined) {
  return value || "Not provided";
}

export default function ProfileChangeReviewList() {
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadRequests() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/profile-change-requests", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Unable to load change requests.");
        return;
      }

      const items: ChangeRequest[] = data.requests ?? [];
      setRequests(items);

      setExpanded((current) => {
        const next = { ...current };
        items.forEach((item) => {
          if (next[item.id] === undefined) next[item.id] = true;
        });
        return next;
      });
    } catch {
      setError("Could not contact the server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRequests();
  }, []);

  async function review(
    requestId: string,
    action: "APPROVE" | "REJECT"
  ) {
    const prompt =
      action === "APPROVE"
        ? "Approve this change? The member's existing details will be updated."
        : "Reject this change request?";

    if (!window.confirm(prompt)) return;

    setBusyId(requestId);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/admin/profile-change-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId,
          action,
          adminNote: notes[requestId] ?? "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Unable to review this request.");
        return;
      }

      setRequests((current) =>
        current.filter((item) => item.id !== requestId)
      );

      setMessage(data.message ?? "Request reviewed successfully.");
    } catch {
      setError("Could not contact the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  function renderValues(
    values: Record<string, string | null>,
    section: ChangeRequest["section"]
  ) {
    const entries = Object.entries(values);

    if (entries.length === 0) {
      return (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No existing details
        </p>
      );
    }

    return (
      <div className="space-y-3">
        {entries.map(([key, value]) => (
          <div key={key}>
            <p className="text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              {fieldLabels[key] ?? key}
            </p>
            <p className="mt-1 break-all text-sm font-medium text-slate-900 dark:text-slate-100">
              {key === "address" && section === "WALLET"
                ? displayValue(value)
                : displayValue(value)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">
        Loading profile change requests...
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Pending Requests
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Review member profile, wallet and bank detail changes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRequests()}
          disabled={busyId !== null}
          className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Refresh
        </button>
      </div>

      {message && (
        <p
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200"
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Requests awaiting review
        </p>
        <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">
          {requests.length}
        </p>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            No pending profile changes
          </h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            New member change requests will appear here.
          </p>
        </div>
      ) : (
        requests.map((item) => (
          <article
            key={item.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 md:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {item.member.name || "Unknown member"}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {item.member.email ?? "Mobile account"}
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {item.member.phoneE164 ?? "Phone not provided"}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Submitted: {new Date(item.createdAt).toLocaleString()}
                </p>
              </div>

              <div className="flex flex-col items-start gap-2 sm:items-end">
                <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                  {item.section}
                </span>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                  PENDING
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setExpanded((current) => ({
                  ...current,
                  [item.id]: !current[item.id],
                }))
              }
              className="mt-5 w-full rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              {expanded[item.id] ? "− Hide request details" : "+ View request details"}
            </button>

            {expanded[item.id] && (
              <>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                    <h4 className="mb-4 font-bold text-slate-800 dark:text-white">
                      Current Details
                    </h4>
                    {renderValues(item.current, item.section)}
                  </div>

                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
                    <h4 className="mb-4 font-bold text-blue-900 dark:text-blue-200">
                      Proposed Details
                    </h4>
                    {renderValues(item.proposed, item.section)}
                  </div>
                </div>

                {item.section === "BANK" && (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    Bank account numbers are protected. Only the last four
                    digits are displayed to administrators.
                  </p>
                )}

                <div className="mt-5">
                  <label
                    htmlFor={`admin-note-${item.id}`}
                    className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Admin note (optional)
                  </label>

                  <textarea
                    id={`admin-note-${item.id}`}
                    value={notes[item.id] ?? ""}
                    onChange={(event) =>
                      setNotes((current) => ({
                        ...current,
                        [item.id]: event.target.value,
                      }))
                    }
                    maxLength={1000}
                    rows={2}
                    placeholder="Enter your review note..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                  />

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void review(item.id, "APPROVE")}
                      className="rounded-xl bg-blue-900 px-5 py-3 text-sm font-semibold !text-white hover:bg-blue-950 disabled:opacity-50"
                    >
                      {busyId === item.id ? "Processing..." : "Approve"}
                    </button>

                    <button
                      type="button"
                      disabled={busyId !== null}
                      onClick={() => void review(item.id, "REJECT")}
                      className="rounded-xl border border-red-300 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </>
            )}
          </article>
        ))
      )}
    </section>
  );
}
