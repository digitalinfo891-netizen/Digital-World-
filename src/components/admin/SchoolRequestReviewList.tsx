 "use client";

import { useEffect, useState } from "react";

type SchoolRequest = {
  id: string;
  pinCode: string;
  schoolName: string;
  schoolAddress: string | null;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  requestNote: string | null;
  status: string;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  requestedBy: {
    id: string;
    name: string;
    email: string | null;
    phoneE164: string | null;
    postalCode: string | null;
  };
  reviewedBy: { id: string; name: string } | null;
};

export default function SchoolRequestReviewList() {
  const [requests, setRequests] = useState<SchoolRequest[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function loadRequests() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/schools/requests", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Unable to load school requests.");
        return;
      }
      setRequests(data.requests ?? []);
    } catch {
      setError("Could not contact the server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRequests();
  }, []);

  async function review(requestId: string, action: "APPROVE" | "REJECT") {
    const prompt = action === "APPROVE"
      ? "Approve this school? It will become the approved school for this PIN code."
      : "Reject this school request? The PIN code will become available for a new request.";
    if (!window.confirm(prompt)) return;

    setBusyId(requestId);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/schools/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId, action, adminNote: notes[requestId] ?? "" }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "Unable to review this school request.");
        return;
      }
      setRequests((current) => current.filter((item) => item.id !== requestId));
      setMessage(data.message ?? "School request reviewed successfully.");
    } catch {
      setError("Could not contact the server. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">Loading school requests...</div>;
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Pending School Requests</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Review school submissions and approve one school for each PIN code.</p>
        </div>
        <button type="button" onClick={() => void loadRequests()} disabled={busyId !== null} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">Refresh</button>
      </div>

      {message && <p role="status" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200">{message}</p>}
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
        <p className="text-sm text-slate-600 dark:text-slate-300">Requests awaiting review</p>
        <p className="mt-1 text-3xl font-bold text-slate-900 dark:text-white">{requests.length}</p>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">No pending school requests</h3>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">New school submissions will appear here.</p>
        </div>
      ) : requests.map((item) => (
        <article key={item.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800 md:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{item.schoolName}</h3>
              <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">PIN code: {item.pinCode}</p>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Requested by: {item.requestedBy.name || "Unknown member"}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{item.requestedBy.email ?? "No email"} · {item.requestedBy.phoneE164 ?? "No phone"}</p>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Submitted: {new Date(item.createdAt).toLocaleString()}</p>
            </div>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-200">PENDING</span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
              <h4 className="mb-3 font-bold text-slate-800 dark:text-white">School details</h4>
              <dl className="space-y-2 text-sm">
                <div><dt className="text-xs font-semibold uppercase text-slate-500">Address</dt><dd className="mt-1 whitespace-pre-wrap text-slate-900 dark:text-slate-100">{item.schoolAddress || "Not provided"}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-slate-500">Contact person</dt><dd className="mt-1 text-slate-900 dark:text-slate-100">{item.contactName || "Not provided"}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-slate-500">Contact phone</dt><dd className="mt-1 text-slate-900 dark:text-slate-100">{item.contactPhone || "Not provided"}</dd></div>
                <div><dt className="text-xs font-semibold uppercase text-slate-500">Contact email</dt><dd className="mt-1 break-all text-slate-900 dark:text-slate-100">{item.contactEmail || "Not provided"}</dd></div>
              </dl>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
              <h4 className="mb-3 font-bold text-slate-800 dark:text-white">Member request note</h4>
              <p className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">{item.requestNote || "No note provided."}</p>
            </div>
          </div>

          <div className="mt-5">
            <label htmlFor={`school-admin-note-${item.id}`} className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Admin note (optional)</label>
            <textarea id={`school-admin-note-${item.id}`} value={notes[item.id] ?? ""} onChange={(event) => setNotes((current) => ({ ...current, [item.id]: event.target.value }))} maxLength={1000} rows={2} placeholder="Enter your review note..." className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-600 dark:bg-slate-900 dark:text-white" />
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" disabled={busyId !== null} onClick={() => void review(item.id, "APPROVE")} className="rounded-xl bg-blue-900 px-5 py-3 text-sm font-semibold !text-white hover:bg-blue-950 disabled:opacity-50">{busyId === item.id ? "Processing..." : "Approve school"}</button>
              <button type="button" disabled={busyId !== null} onClick={() => void review(item.id, "REJECT")} className="rounded-xl border border-red-300 px-5 py-3 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950">Reject request</button>
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
