
"use client";

import { useEffect, useMemo, useState } from "react";

type Status = "PENDING" | "IN_PROGRESS" | "RESOLVED" | "REJECTED";

type Topic =
  | "ACCOUNT_LOGIN"
  | "CREDIT_ACTIVATION"
  | "WALLET_PAYMENT_REWARDS"
  | "COURSE_LEARNING"
  | "SCHOOL_INSTITUTE"
  | "OTHER";

type SupportRequest = {
  id: string;
  fullName: string;
  mobile: string;
  username: string | null;
  topic: Topic;
  message: string;
  status: Status;
  adminNote: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

const topics: Record<Topic, string> = {
  ACCOUNT_LOGIN: "Account / Login Assistance",
  CREDIT_ACTIVATION: "Credit Activation / Lifetime Access",
  WALLET_PAYMENT_REWARDS: "Wallet / Payment / Rewards",
  COURSE_LEARNING: "Course / Learning Support",
  SCHOOL_INSTITUTE: "School / Institute Support",
  OTHER: "Others",
};

const statuses: Status[] = [
  "PENDING",
  "IN_PROGRESS",
  "RESOLVED",
  "REJECTED",
];

const statusLabels: Record<Status, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In Progress",
  RESOLVED: "Resolved",
  REJECTED: "Rejected",
};

function statusStyle(status: Status) {
  switch (status) {
    case "PENDING":
      return "border border-amber-400 bg-amber-100 text-amber-950 dark:border-amber-500 dark:bg-amber-900 dark:text-amber-100";
    case "IN_PROGRESS":
      return "border border-blue-400 bg-blue-100 text-blue-950 dark:border-blue-500 dark:bg-blue-900 dark:text-blue-100";
    case "RESOLVED":
      return "border border-emerald-400 bg-emerald-100 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-900 dark:text-emerald-100";
    case "REJECTED":
      return "border border-red-400 bg-red-100 text-red-950 dark:border-red-500 dark:bg-red-900 dark:text-red-100";
  }
}

function stamp(value: string) {
  return new Date(value).toLocaleString();
}

const cardStyle =
  "rounded-2xl border border-orange-200 bg-white p-4 shadow-sm dark:border-purple-700 dark:bg-[#211832]";

const fieldStyle =
  "mt-2 w-full rounded-xl border border-orange-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-200 dark:border-purple-600 dark:bg-[#171126] dark:text-white dark:focus:border-pink-500 dark:focus:ring-pink-900";

export default function SupportRequestManager() {
  const [requests, setRequests] = useState<SupportRequest[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadRequests() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/support-requests", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Unable to load support requests.");
        return;
      }

      const items: SupportRequest[] = data.requests ?? [];
      setRequests(items);

      setNotes((current) => {
        const next = { ...current };

        items.forEach((item) => {
          if (next[item.id] === undefined) {
            next[item.id] = item.adminNote ?? "";
          }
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

  async function updateRequest(
    item: SupportRequest,
    nextStatus: Status,
  ) {
    if (item.status === nextStatus) {
      setError(
        "The status is unchanged. Saving an admin note requires the admin API to support note-only updates.",
      );
      return;
    }

    const prompt =
      nextStatus === "RESOLVED"
        ? "Mark this support request as resolved?"
        : nextStatus === "REJECTED"
          ? "Reject this support request?"
          : nextStatus === "IN_PROGRESS"
            ? "Move this request to In Progress?"
            : "Reopen this request as Pending?";

    if (!window.confirm(prompt)) return;

    setBusyId(item.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/admin/support-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: item.id,
          status: nextStatus,
          adminNote: notes[item.id] ?? "",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error ?? "Unable to update this request.");
        return;
      }

      await loadRequests();
      setMessage(data.message ?? "Support request updated successfully.");
    } catch {
      setError("Could not contact the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const filteredRequests = useMemo(() => {
    return requests.filter((item) => {
      const matchesStatus =
        statusFilter === "ALL" || item.status === statusFilter;

      const matchesTopic =
        topicFilter === "ALL" || item.topic === topicFilter;

      return matchesStatus && matchesTopic;
    });
  }, [requests, statusFilter, topicFilter]);

  const counts = useMemo(
    () => ({
      total: requests.length,
      pending: requests.filter((x) => x.status === "PENDING").length,
      inProgress: requests.filter((x) => x.status === "IN_PROGRESS").length,
      resolved: requests.filter((x) => x.status === "RESOLVED").length,
      rejected: requests.filter((x) => x.status === "REJECTED").length,
    }),
    [requests],
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: "Total", value: counts.total },
          { label: "Pending", value: counts.pending },
          { label: "In Progress", value: counts.inProgress },
          { label: "Resolved", value: counts.resolved },
          { label: "Rejected", value: counts.rejected },
        ].map((item) => (
          <div key={item.label} className={cardStyle}>
            <p className="text-sm font-medium text-slate-600 dark:text-purple-200">
              {item.label}
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-950 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm dark:border-purple-700 dark:bg-[#211832]">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-800 dark:text-purple-100">
              Filter by status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className={fieldStyle}
              >
                <option value="ALL">All Statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {statusLabels[status]}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm font-semibold text-slate-800 dark:text-purple-100">
              Filter by topic
              <select
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                className={fieldStyle}
              >
                <option value="ALL">All Topics</option>
                {(Object.keys(topics) as Topic[]).map((topic) => (
                  <option key={topic} value={topic}>
                    {topics[topic]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => void loadRequests()}
            disabled={loading}
            className="rounded-xl bg-orange-500 px-5 py-2.5 font-semibold text-white shadow-sm transition hover:bg-orange-600 disabled:opacity-50 dark:bg-purple-600 dark:hover:bg-pink-600"
          >
            {loading ? "Loading..." : "Refresh Requests"}
          </button>
        </div>
      </section>

      {message && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-100">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-900 dark:border-red-700 dark:bg-red-950 dark:text-red-100">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-orange-200 bg-white p-10 text-center text-slate-600 dark:border-purple-700 dark:bg-[#211832] dark:text-purple-200">
          Loading support requests...
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="rounded-2xl border border-orange-200 bg-white p-10 text-center dark:border-purple-700 dark:bg-[#211832]">
          <h3 className="text-lg font-bold text-slate-950 dark:text-white">
            No Support Requests Found
          </h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-purple-200">
            No requests match the selected filters.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRequests.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm transition hover:border-orange-300 dark:border-purple-600 dark:bg-[#241633] dark:hover:border-pink-600"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-950 dark:text-white">
                    {item.fullName}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-purple-200">
                    Submitted: {stamp(item.createdAt)}
                  </p>
                </div>

                <span
                  className={`inline-flex w-fit rounded-full px-3 py-1.5 text-xs font-bold ${statusStyle(item.status)}`}
                >
                  {statusLabels[item.status]}
                </span>
              </div>

              {/* Contact and topic details */}
              <div className="mt-4 grid gap-3 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm dark:border-purple-500 dark:bg-[#171126] sm:grid-cols-2">
                <div>
                  <span className="font-semibold !text-slate-600 dark:!text-purple-200">
                    Mobile:
                  </span>{" "}
                  <a
                    href={`tel:${item.mobile}`}
                    className="font-bold !text-orange-800 hover:underline dark:!text-pink-200"
                  >
                    {item.mobile}
                  </a>
                </div>

                <div>
                  <span className="font-semibold !text-slate-600 dark:!text-purple-200">
                    Username:
                  </span>{" "}
                  <span className="font-semibold !text-slate-950 dark:!text-white">
                    {item.username || "Not provided"}
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <span className="font-semibold !text-slate-600 dark:!text-purple-200">
                    Topic:
                  </span>{" "}
                  <span className="font-bold !text-slate-950 dark:!text-white">
                    {topics[item.topic]}
                  </span>
                </div>
              </div>

              <div className="mt-4">
                <h4 className="text-sm font-bold text-slate-800 dark:text-purple-100">
                  Request Message
                </h4>
                <p className="mt-2 whitespace-pre-wrap rounded-xl border border-orange-200 bg-white p-4 text-sm leading-6 text-slate-800 dark:border-purple-600 dark:bg-[#171126] dark:text-white">
                  {item.message}
                </p>
              </div>

              <div className="mt-4">
                <label className="text-sm font-bold text-slate-800 dark:text-purple-100">
                  Internal Admin Note
                  <textarea
                    value={notes[item.id] ?? ""}
                    onChange={(e) =>
                      setNotes((current) => ({
                        ...current,
                        [item.id]: e.target.value,
                      }))
                    }
                    maxLength={1000}
                    rows={3}
                    placeholder="Add an internal note. This is not visible to the visitor."
                    className={fieldStyle + " resize-y"}
                  />
                </label>
                <p className="mt-1 text-xs text-slate-500 dark:text-purple-300">
                  Internal only · Maximum 1000 characters
                </p>
              </div>

              <div className="mt-4 flex flex-col gap-3 border-t border-orange-200 pt-4 dark:border-purple-700 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-slate-600 dark:text-purple-300">
                  {item.reviewedAt
                    ? `Last reviewed: ${stamp(item.reviewedAt)}`
                    : "Not reviewed yet"}
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={item.status}
                    disabled={busyId === item.id}
                    onChange={(e) =>
                      void updateRequest(item, e.target.value as Status)
                    }
                    className="min-w-40 rounded-xl border border-orange-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-orange-500 dark:border-purple-600 dark:bg-[#171126] dark:text-white dark:focus:border-pink-500"
                  >
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {statusLabels[status]}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void updateRequest(item, item.status)}
                    className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-2 text-sm font-semibold text-orange-950 transition hover:bg-orange-100 disabled:opacity-50 dark:border-purple-600 dark:bg-purple-950 dark:text-purple-100 dark:hover:bg-purple-900"
                  >
                    {busyId === item.id ? "Saving..." : "Save Note / Status"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
