
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search, RefreshCw, HandCoins, Wallet, IndianRupee,
  CheckCircle2, XCircle, Clock, ArrowDownToLine,
  ArrowUpFromLine, History, Settings, Users, ExternalLink,
} from "lucide-react";

type Asset = "INR" | "USDT" | "SMO" | "SST" | "SMM";

type Member = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  phoneE164: string | null;
};

type Repayment = {
  id: string;
  method: string;
  status: string;
  paymentAmount: string;
  paymentCurrency: string;
  loanAmount: string;
  network: string | null;
  transactionRef: string | null;
  proofUrl: string | null;
  payerReference: string | null;
  adminNote: string | null;
  createdAt: string;
};

type Disbursement = {
  id: string;
  asset: Asset;
  amount: string;
  destinationType: string;
  transactionRef: string | null;
  status: string;
  adminNote: string | null;
  processedAt: string | null;
  createdAt: string;
};

type Loan = {
  id: string;
  userId: string;
  asset: Asset;
  principal: string;
  outstanding: string;
  status: string;
  notes: string | null;
  createdAt: string;
  member: {
    id: string;
    name: string;
    username: string | null;
    email: string | null;
    phoneE164: string | null;
    isActive: boolean;
    isDemo: boolean;
  };
  createdBy: { id: string; name: string };
  repayments: Repayment[];
  disbursements: Disbursement[];
  transactions: {
    id: string;
    type: string;
    amount: string;
    reference: string | null;
    note: string | null;
    createdAt: string;
  }[];
  auditHistory: {
    id: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }[];
};

type ApiData = {
  loans: Loan[];
  walletBalances: {
    id: string;
    userId: string;
    asset: Asset;
    balance: string;
    user: { id: string; name: string };
  }[];
  summary: {
    loanCount: number;
    totalPrincipal: string;
    totalOutstanding: string;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const assets: Asset[] = ["INR", "USDT", "SMO", "SST", "SMM"];

function money(value: string | number | null | undefined, asset: string) {
  const amount = Number(value ?? 0);
  return `${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 8,
  })} ${asset}`;
}

function date(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("en-IN") : "—";
}

function Status({ value }: { value: string }) {
  const color =
    value === "APPROVED" || value === "COMPLETED" || value === "ACTIVE"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
      : value === "REJECTED" || value === "CANCELLED" || value === "CLOSED"
        ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300";

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${color}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}

export default function LoansManager() {
  const [data, setData] = useState<ApiData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [search, setSearch] = useState("");
  const [assetFilter, setAssetFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  const [memberSearch, setMemberSearch] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedMember, setSelectedMember] = useState("");
  const [allotAsset, setAllotAsset] = useState<Asset>("INR");
  const [allotAmount, setAllotAmount] = useState("");
  const [allotNotes, setAllotNotes] = useState("");

  const [rate, setRate] = useState("100");
  const [savingRate, setSavingRate] = useState(false);

  const [disbursementLoan, setDisbursementLoan] = useState("");
  const [disbursementAmount, setDisbursementAmount] = useState("");
  const [destinationType, setDestinationType] = useState<"BANK" | "USDT_WALLET">("BANK");
  const [disbursementNote, setDisbursementNote] = useState("");

  const [reviewRef, setReviewRef] = useState<Record<string, string>>({});
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const request = useCallback(async (url: string, options?: RequestInit) => {
    const response = await fetch(url, {
      ...options,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(result.error || "Request failed.");
    }

    return result;
  }, []);

  const loadLoans = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        search,
      });

      if (assetFilter !== "ALL") params.set("asset", assetFilter);
      if (statusFilter !== "ALL") params.set("status", statusFilter);

      const result = await request(`/api/admin/loans?${params}`);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load loans.");
    } finally {
      setLoading(false);
    }
  }, [request, page, search, assetFilter, statusFilter]);

  const loadRate = useCallback(async () => {
    try {
      const result = await request("/api/admin/loans/exchange-rate");
      setRate(String(result.rate ?? "100"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load exchange rate.");
    }
  }, [request]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadLoans(), 300);
    return () => window.clearTimeout(timer);
  }, [loadLoans]);

  useEffect(() => {
    void loadRate();
  }, [loadRate]);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      try {
        if (!memberSearch.trim()) {
          setMembers([]);
          return;
        }

        const result = await request(
          `/api/admin/loans/members?search=${encodeURIComponent(memberSearch)}`
        );
        setMembers(result.members ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Member search failed.");
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [memberSearch, request]);

  const pendingRepayments = useMemo(
    () => (data?.loans ?? []).flatMap((loan) =>
      loan.repayments
        .filter((item) => item.status === "UNDER_REVIEW" || item.status === "PENDING")
        .map((item) => ({ ...item, loan }))
    ),
    [data]
  );

  const pendingDisbursements = useMemo(
    () => (data?.loans ?? []).flatMap((loan) =>
      loan.disbursements
        .filter((item) => ["PENDING", "PROCESSING"].includes(item.status))
        .map((item) => ({ ...item, loan }))
    ),
    [data]
  );

  async function submitAllotment(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedMember) {
      setError("Select an eligible member first.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/api/admin/loans/allot", {
        method: "POST",
        body: JSON.stringify({
          userId: selectedMember,
          asset: allotAsset,
          amount: allotAmount,
          notes: allotNotes,
        }),
      });

      setMessage(result.message || "Loan allotted successfully.");
      setAllotAmount("");
      setAllotNotes("");
      setSelectedMember("");
      setMemberSearch("");
      setMembers([]);
      await loadLoans();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Loan allotment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveRate(event: React.FormEvent) {
    event.preventDefault();
    setSavingRate(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/api/admin/loans/exchange-rate", {
        method: "PATCH",
        body: JSON.stringify({ rate }),
      });
      setMessage(result.message || "Exchange rate updated.");
      setRate(String(result.rate));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update rate.");
    } finally {
      setSavingRate(false);
    }
  }

  async function reviewRepayment(
    repaymentId: string,
    action: "APPROVE" | "REJECT"
  ) {
    const adminNote = reviewNote[repaymentId] ?? "";

    if (action === "REJECT" && !adminNote.trim()) {
      setError("Enter a reason before rejecting a repayment.");
      return;
    }

    if (!window.confirm(`Confirm ${action.toLowerCase()} repayment?`)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/api/admin/loans/repayments/review", {
        method: "POST",
        body: JSON.stringify({ repaymentId, action, adminNote }),
      });

      setMessage(result.message || `Repayment ${action.toLowerCase()}d.`);
      await loadLoans();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Repayment review failed.");
    } finally {
      setBusy(false);
    }
  }

  async function createDisbursement(event: React.FormEvent) {
    event.preventDefault();

    if (!disbursementLoan || !disbursementAmount) {
      setError("Select a loan and enter a disbursement amount.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/api/admin/loans/disbursements", {
        method: "POST",
        body: JSON.stringify({
          loanId: disbursementLoan,
          amount: disbursementAmount,
          destinationType,
          note: disbursementNote,
        }),
      });

      setMessage(result.message || "Disbursement request created.");
      setDisbursementAmount("");
      setDisbursementNote("");
      setDisbursementLoan("");
      await loadLoans();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Disbursement request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function reviewDisbursement(
    disbursementId: string,
    action: "PROCESSING" | "COMPLETE" | "REJECT" | "CANCEL"
  ) {
    const transactionRef = reviewRef[disbursementId] ?? "";
    const note = reviewNote[disbursementId] ?? "";

    if (action === "COMPLETE" && !transactionRef.trim()) {
      setError("Enter the actual bank or blockchain transaction reference.");
      return;
    }

    if (["REJECT", "CANCEL"].includes(action) && !note.trim()) {
      setError("Enter a reason for rejecting or cancelling.");
      return;
    }

    const confirmation =
      action === "COMPLETE"
        ? "Confirm that the external transfer has actually been completed?"
        : `Confirm ${action.toLowerCase()} disbursement?`;

    if (!window.confirm(confirmation)) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const result = await request("/api/admin/loans/disbursements/review", {
        method: "POST",
        body: JSON.stringify({
          disbursementId,
          action,
          transactionRef,
          note,
        }),
      });

      setMessage(result.message || `Disbursement ${action.toLowerCase()} updated.`);
      await loadLoans();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Disbursement review failed.");
    } finally {
      setBusy(false);
    }
  }

  const summary = data?.summary;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-blue-600">ADMINISTRATION</p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
            Loan Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage loan allotments, repayments, wallets and external disbursements.
          </p>
        </div>

        <button
          onClick={() => void loadLoans()}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
          {message}
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total Loans", value: summary?.loanCount ?? 0, icon: HandCoins },
          { label: "Total Principal", value: money(summary?.totalPrincipal, "mixed"), icon: IndianRupee },
          { label: "Outstanding", value: money(summary?.totalOutstanding, "mixed"), icon: Wallet },
          { label: "Wallet Records", value: data?.walletBalances.length ?? 0, icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <article key={item.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">{item.label}</p>
                <Icon size={20} className="text-blue-600" />
              </div>
              <p className="mt-3 break-words text-2xl font-extrabold text-slate-900 dark:text-white">{item.value}</p>
            </article>
          );
        })}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <form onSubmit={submitAllotment} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <ArrowDownToLine className="text-blue-600" />
            <h2 className="font-bold text-slate-900 dark:text-white">Allot New Loan</h2>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300">Search eligible member</label>
            <input
              value={memberSearch}
              onChange={(e) => {
                setMemberSearch(e.target.value);
                setSelectedMember("");
              }}
              placeholder="Search name, email, phone or member ID"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {members.length > 0 && !selectedMember && (
              <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
                {members.map((member) => (
                  <button
                    type="button"
                    key={member.id}
                    onClick={() => {
                      setSelectedMember(member.id);
                      setMemberSearch(`${member.name} (${member.username ?? member.id})`);
                      setMembers([]);
                    }}
                    className="block w-full border-b border-slate-100 px-3 py-3 text-left text-sm hover:bg-blue-50 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span className="block font-bold text-slate-900 dark:text-white">{member.name}</span>
                    <span className="text-xs text-slate-500">{member.email || member.phoneE164 || member.id}</span>
                  </button>
                ))}
              </div>
            )}
            {selectedMember && <p className="mt-1 text-xs text-emerald-600">Eligible member selected.</p>}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300">Asset</label>
              <select value={allotAsset} onChange={(e) => setAllotAsset(e.target.value as Asset)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                {assets.map((asset) => <option key={asset}>{asset}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300">Principal amount</label>
              <input required type="number" min="0.00000001" step="0.00000001" value={allotAmount} onChange={(e) => setAllotAmount(e.target.value)} placeholder="Enter amount" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            </div>
          </div>

          <textarea value={allotNotes} onChange={(e) => setAllotNotes(e.target.value)} maxLength={1000} rows={2} placeholder="Loan notes (optional)" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />

          <button disabled={busy || !selectedMember || !allotAmount} className="w-full rounded-xl bg-blue-600 px-4 py-3 font-bold text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? "Processing..." : "Allot Loan and Credit Wallet"}
          </button>
          <p className="text-xs text-slate-500">Only active, non-demo learner accounts are eligible. Allotment credits the internal loan wallet.</p>
        </form>

        <form onSubmit={saveRate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Settings className="text-blue-600" />
            <h2 className="font-bold text-slate-900 dark:text-white">Loan Exchange Rate</h2>
          </div>
          <p className="text-sm text-slate-500 dark:text-slate-400">Configure the USDT to INR conversion rate used for new external repayments.</p>
          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700 dark:text-slate-300">1 USDT = INR</label>
            <input required type="number" min="0.0001" step="0.0001" value={rate} onChange={(e) => setRate(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-lg font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
            Current setting: 1 USDT = ₹{rate || "0"}
          </div>
          <button disabled={savingRate || !rate} className="rounded-xl bg-slate-900 px-4 py-3 font-bold text-white hover:bg-slate-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-700">
            {savingRate ? "Saving..." : "Update Exchange Rate"}
          </button>
          <p className="text-xs text-slate-500">Previously submitted repayments retain their original exchange-rate snapshots.</p>
        </form>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <ArrowUpFromLine className="text-blue-600" />
          <h2 className="font-bold text-slate-900 dark:text-white">Create External Disbursement</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Create a reserved disbursement request. Complete the actual bank or blockchain transfer separately before marking it completed.</p>

        <form onSubmit={createDisbursement} className="grid gap-3 lg:grid-cols-4">
          <select required value={disbursementLoan} onChange={(e) => {
            setDisbursementLoan(e.target.value);
            const selected = data?.loans.find((loan) => loan.id === e.target.value);
            setDestinationType(selected?.asset === "USDT" ? "USDT_WALLET" : "BANK");
          }} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
            <option value="">Select loan</option>
            {(data?.loans ?? []).filter((loan) => loan.status === "ACTIVE" && ["INR", "USDT"].includes(loan.asset)).map((loan) => (
              <option key={loan.id} value={loan.id}>{loan.member.name} — {loan.asset} — {money(loan.outstanding, loan.asset)}</option>
            ))}
          </select>
          <input required type="number" min="0.00000001" step="0.00000001" value={disbursementAmount} onChange={(e) => setDisbursementAmount(e.target.value)} placeholder="Amount" className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          <select value={destinationType} onChange={(e) => setDestinationType(e.target.value as "BANK" | "USDT_WALLET")} className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white">
            <option value="BANK">Registered bank account</option>
            <option value="USDT_WALLET">Registered USDT wallet</option>
          </select>
          <input value={disbursementNote} onChange={(e) => setDisbursementNote(e.target.value)} placeholder="Admin note (optional)" className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          <button disabled={busy || !disbursementLoan || !disbursementAmount} className="rounded-xl bg-blue-600 px-4 py-3 font-bold text-white hover:bg-blue-700 disabled:opacity-50 lg:col-span-4">
            {busy ? "Processing..." : "Create Reserved Disbursement"}
          </button>
        </form>
        <p className="text-xs text-amber-600">SMO, SST and SMM loans are internal-wallet only and cannot be externally disbursed.</p>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">Loan Records</h2>
          <span className="text-sm text-slate-500">{data?.pagination.total ?? 0} records</span>
        </div>

        <div className="grid gap-3 md:grid-cols-[1fr_180px_180px]">
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search member name, email, phone or ID" className="w-full rounded-xl border border-slate-300 bg-white py-3 pl-10 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
          </div>
          <select value={assetFilter} onChange={(e) => { setAssetFilter(e.target.value); setPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white">
            <option value="ALL">All assets</option>
            {assets.map((asset) => <option key={asset}>{asset}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white">
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="CLOSED">Closed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading && !data ? (
          <div className="rounded-xl border border-slate-200 p-10 text-center text-slate-500 dark:border-slate-700">Loading loan records...</div>
        ) : (
          <div className="space-y-4">
            {(data?.loans ?? []).map((loan) => (
              <article key={loan.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-700">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white">{loan.member.name}</h3>
                    <p className="mt-1 text-xs text-slate-500">{loan.member.email || loan.member.phoneE164 || loan.member.id}</p>
                    <p className="mt-1 text-xs text-slate-400">Loan ID: {loan.id}</p>
                  </div>
                  <Status value={loan.status} />
                </div>
                <div className="grid gap-3 p-4 sm:grid-cols-3">
                  <div><p className="text-xs text-slate-500">Asset</p><p className="mt-1 font-bold text-slate-900 dark:text-white">{loan.asset}</p></div>
                  <div><p className="text-xs text-slate-500">Principal</p><p className="mt-1 font-bold text-slate-900 dark:text-white">{money(loan.principal, loan.asset)}</p></div>
                  <div><p className="text-xs text-slate-500">Outstanding</p><p className="mt-1 font-bold text-amber-600">{money(loan.outstanding, loan.asset)}</p></div>
                </div>

                {loan.notes && <p className="px-4 pb-3 text-sm text-slate-500">{loan.notes}</p>}

                {loan.repayments.length > 0 && (
                  <div className="border-t border-slate-200 p-4 dark:border-slate-700">
                    <h4 className="mb-3 flex items-center gap-2 font-bold text-slate-800 dark:text-white"><ArrowDownToLine size={16} /> Repayments</h4>
                    <div className="space-y-3">
                      {loan.repayments.map((repayment) => (
                        <div key={repayment.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{money(repayment.paymentAmount, repayment.paymentCurrency)} <span className="text-xs font-normal text-slate-500">({repayment.method})</span></p>
                              <p className="mt-1 text-xs text-slate-500">Loan reduction: {money(repayment.loanAmount, loan.asset)} · {date(repayment.createdAt)}</p>
                              {repayment.transactionRef && <p className="mt-1 break-all text-xs text-slate-500">Reference: {repayment.transactionRef}</p>}
                              {repayment.payerReference && <p className="mt-1 text-xs text-slate-500">Payer reference: {repayment.payerReference}</p>}
                            </div>
                            <Status value={repayment.status} />
                          </div>
                          {repayment.proofUrl && (
                            <a href={repayment.proofUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-blue-600">View payment proof <ExternalLink size={13} /></a>
                          )}
                          {["UNDER_REVIEW", "PENDING"].includes(repayment.status) && (
                            <div className="mt-3 space-y-2">
                              <input value={reviewNote[repayment.id] ?? ""} onChange={(e) => setReviewNote((old) => ({ ...old, [repayment.id]: e.target.value }))} placeholder="Admin note (required for rejection)" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                              <div className="flex gap-2">
                                <button disabled={busy} onClick={() => void reviewRepayment(repayment.id, "APPROVE")} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Approve</button>
                                <button disabled={busy} onClick={() => void reviewRepayment(repayment.id, "REJECT")} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Reject</button>
                              </div>
                            </div>
                          )}
                          {repayment.adminNote && <p className="mt-2 text-xs text-slate-500">Admin note: {repayment.adminNote}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {loan.disbursements.length > 0 && (
                  <div className="border-t border-slate-200 p-4 dark:border-slate-700">
                    <h4 className="mb-3 flex items-center gap-2 font-bold text-slate-800 dark:text-white"><ArrowUpFromLine size={16} /> Disbursements</h4>
                    <div className="space-y-3">
                      {loan.disbursements.map((item) => (
                        <div key={item.id} className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-bold text-slate-900 dark:text-white">{money(item.amount, item.asset)} · {item.destinationType}</p>
                              <p className="mt-1 text-xs text-slate-500">{date(item.createdAt)}</p>
                              {item.transactionRef && <p className="mt-1 break-all text-xs text-slate-500">Reference: {item.transactionRef}</p>}
                            </div>
                            <Status value={item.status} />
                          </div>
                          {["PENDING", "PROCESSING"].includes(item.status) && (
                            <div className="mt-3 space-y-2">
                              <input value={reviewRef[item.id] ?? ""} onChange={(e) => setReviewRef((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Actual bank UTR / blockchain transaction hash" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                              <input value={reviewNote[item.id] ?? ""} onChange={(e) => setReviewNote((old) => ({ ...old, [item.id]: e.target.value }))} placeholder="Admin note / rejection reason" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                              <div className="flex flex-wrap gap-2">
                                {item.status === "PENDING" && <button disabled={busy} onClick={() => void reviewDisbursement(item.id, "PROCESSING")} className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white">Mark processing</button>}
                                <button disabled={busy} onClick={() => void reviewDisbursement(item.id, "COMPLETE")} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Confirm transfer completed</button>
                                <button disabled={busy} onClick={() => void reviewDisbursement(item.id, "REJECT")} className="rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white">Reject</button>
                                <button disabled={busy} onClick={() => void reviewDisbursement(item.id, "CANCEL")} className="rounded-lg bg-slate-600 px-3 py-2 text-xs font-bold text-white">Cancel</button>
                              </div>
                            </div>
                          )}
                          {item.adminNote && <p className="mt-2 text-xs text-slate-500">Admin note: {item.adminNote}</p>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(loan.transactions.length > 0 || loan.auditHistory.length > 0) && (
                  <details className="border-t border-slate-200 p-4 dark:border-slate-700">
                    <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200"><History size={16} /> Transactions and audit history</summary>
                    <div className="mt-3 space-y-2">
                      {loan.transactions.map((transaction) => (
                        <div key={transaction.id} className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
                          <p className="font-bold">{transaction.type} · {money(transaction.amount, loan.asset)}</p>
                          <p className="mt-1 text-slate-500">{transaction.reference || transaction.note || "—"} · {date(transaction.createdAt)}</p>
                        </div>
                      ))}
                      {loan.auditHistory.map((log) => (
                        <div key={log.id} className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700">
                          <p className="font-bold">{log.action}</p>
                          <p className="mt-1 text-slate-500">{log.entityType} · {date(log.createdAt)}</p>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
              </article>
            ))}

            {!data?.loans.length && <div className="rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500 dark:border-slate-700">No loan records found.</div>}
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <button disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Previous</button>
          <span className="text-sm text-slate-500">Page {data?.pagination.page ?? page} of {data?.pagination.totalPages ?? 1}</span>
          <button disabled={page >= (data?.pagination.totalPages ?? 1) || loading} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold disabled:opacity-40 dark:border-slate-700">Next</button>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
        <p className="font-bold text-slate-700 dark:text-slate-300">Financial controls</p>
        <p className="mt-1">Loan balances are maintained separately from reward ledgers. Member withdrawal is not available. External disbursement completion records the actual transfer reference and debits the internal loan wallet.</p>
      </section>
    </div>
  );
}
