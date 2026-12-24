"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Search, Users, UserCheck, UserX, RefreshCw,
  ChevronLeft, ChevronRight, ShieldCheck, Mail,
  Phone, CalendarDays, Gift, CreditCard, CheckCircle2, Wallet,
} from "lucide-react";
import { getCountries, getCountryCallingCode } from "libphonenumber-js";
const callingCountries = getCountries().map((country) => ({ country, code: `+${getCountryCallingCode(country)}`, name: new Intl.DisplayNames(["en"], { type: "region" }).of(country) || country })).sort((a, b) => a.country === "IN" ? -1 : b.country === "IN" ? 1 : a.name.localeCompare(b.name));

type UserItem = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  countryCode: string | null;
  phoneE164: string | null;
  postalCode: string | null;
  role: "LEARNER" | "ADMIN" | "SUPER_ADMIN";
  emailVerified: string | null;
  isActive: boolean;
  isDemo: boolean;
  demoBatchId: string | null;
  referralCode: string | null;
  referredById: string | null;
  createdAt: string;
  updatedAt: string;
  referrer: {
    id: string;
    name: string;
    referralCode: string | null;
  } | null;
  creditActivation: {
    id: string;
    feeAmount: string;
    currency: string;
    activatedAt: string;
    activatedBy: {
      id: string;
      name: string | null;
      username: string | null;
    };
  } | null;
  creditWallet: {
    id: string;
    balance: string;
    updatedAt: string | null;
  } | null;
  entitlement: {
    id: string;
    source: "PAYMENT" | "ADMIN";
    grantedById: string | null;
    grantedAt: string;
    revokedAt: string | null;
    reason: string | null;
  } | null;
  _count: {
    payments: number;
    referrals: number;
  };
};

type ApiResponse = {
  users: UserItem[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  counts: {
    total: number;
    active: number;
    inactive: number;
  };
};

type UsersManagerProps = { isSuperAdmin: boolean; };

export default function UsersManager({ isSuperAdmin }: UsersManagerProps) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [demo, setDemo] = useState("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [conversionUser, setConversionUser] = useState<UserItem | null>(null);
  const [converting, setConverting] = useState(false);
  const [conversionError, setConversionError] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [activating, setActivating] = useState(false);
  const [activationMessage, setActivationMessage] = useState("");
  const [activationError, setActivationError] = useState("");
  const [batchPreview, setBatchPreview] = useState<any>(null);
  const [batchPreviewLoading, setBatchPreviewLoading] = useState(false);
  const [batchExecuting, setBatchExecuting] = useState(false);
  const [batchError, setBatchError] = useState("");
  const [batchResult, setBatchResult] = useState<any>(null);
  const [creditUser, setCreditUser] = useState<UserItem | null>(null);
  const [creditWalletData, setCreditWalletData] = useState<any>(null);
  const [creditLoading, setCreditLoading] = useState(false);
  const [creditSaving, setCreditSaving] = useState(false);
  const [creditError, setCreditError] = useState('');
  const [creditMessage, setCreditMessage] = useState('');
  const [creditForm, setCreditForm] = useState({ action: 'DEBIT', amount: '', description: '', paymentMode: 'BANK', utrNumber: '' });
  const [conversionForm, setConversionForm] = useState({
    name: "",
    username: "",
    email: "",
    countryCode: "+91",
    phoneE164: "",
    postalCode: "",
    password: "",
  });

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        search,
        role,
        status,
        demo,
        page: String(page),
      });

      const response = await fetch(
        `/api/admin/users?${params.toString()}`,
        { cache: "no-store" },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load users.");
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load users.",
      );
    } finally {
      setLoading(false);
    }
  }, [search, role, status, demo, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadUsers();
    }, 300);

    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  function changeFilter(
    setter: (value: string) => void,
    value: string,
  ) {
    setter(value);
    setPage(1);
  }

  function openConversion(user: UserItem) {
    setConversionUser(user);
    setConversionError("");
    setConversionForm({ name: user.name || "", username: user.username ?? "", email: user.email ?? "", countryCode: user.countryCode || "+91", phoneE164: user.phoneE164 || "", postalCode: user.postalCode || "", password: "" });
  }

  async function submitConversion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!conversionUser || converting) return;
    setConverting(true);
    setConversionError("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(conversionUser.id)}/convert`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(conversionForm) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Unable to convert demo account.");
      setConversionUser(null);
      setConversionForm((current) => ({ ...current, password: "" }));
      await loadUsers();
    } catch (err) {
      setConversionError(err instanceof Error ? err.message : "Unable to convert demo account.");
    } finally {
      setConverting(false);
    }
  }

  async function openCreditWallet(user: UserItem) {
    setCreditUser(user);
    setCreditWalletData(null);
    setCreditError("");
    setCreditMessage("");
    setCreditForm({ action: "DEBIT", amount: "", description: "", paymentMode: "BANK", utrNumber: "" });
    setCreditLoading(true);
    try {
      const response = await fetch(`/api/admin/users/credit-wallet?userId=${encodeURIComponent(user.id)}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load Credit Wallet.");
      setCreditWalletData(result.wallet);
    } catch (err) {
      setCreditError(err instanceof Error ? err.message : "Unable to load Credit Wallet.");
    } finally {
      setCreditLoading(false);
    }
  }

  async function submitCreditEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!creditUser || creditSaving) return;
    setCreditSaving(true);
    setCreditError("");
    setCreditMessage("");
    try {
      const response = await fetch("/api/admin/users/credit-wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: creditUser.id, ...creditForm }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "Unable to save Credit Wallet entry.");
      setCreditMessage("Credit Wallet entry saved successfully.");
      setCreditForm((current) => ({ ...current, amount: "", description: "", utrNumber: "" }));
      await openCreditWallet(creditUser);
      await loadUsers();
    } catch (err) {
      setCreditError(err instanceof Error ? err.message : "Unable to save Credit Wallet entry.");
    } finally {
      setCreditSaving(false);
    }
  }

  async function loadBatchPreview() {
    if (!isSuperAdmin || batchPreviewLoading || batchExecuting) return;
    setBatchPreviewLoading(true);
    setBatchError("");
    setBatchResult(null);
    setBatchPreview(null);
    try {
      const response = await fetch("/api/admin/users/credit-activation/preview", { method: "GET", cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || "Unable to generate batch preview.");
      setBatchPreview(result);
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : "Unable to generate batch preview.");
    } finally {
      setBatchPreviewLoading(false);
    }
  }

  async function executeBatchCreditActivation() {
    if (!isSuperAdmin || batchExecuting || batchPreviewLoading) return;
    const preview = batchPreview;
    if (!preview?.eligible || !preview.previewToken || preview.actual?.memberCount !== 1650 || preview.actual?.totalDebitInr !== 330000 || preview.balanceCheck?.sufficientBalanceCount !== 1650 || preview.balanceCheck?.insufficientBalanceCount !== 0 || preview.balanceCheck?.missingWalletCount !== 0) {
      setBatchError("A valid preview matching exactly 1,650 members and 3,30,000 is required. Generate a fresh preview.");
      return;
    }
    const confirmed = window.confirm("FINAL CONFIRMATION - BATCH CREDIT ACTIVATION\n\nMembers: 1,650\nFee per member: 200\nTotal Credit Wallet debit: 3,30,000\n\nThis will create 1,650 Credit Activation records and 1,650 wallet debit transactions. Existing referral and milestone reward eligibility will remain unchanged.\n\nProceed only if you approve this exact batch.");
    if (!confirmed) return;
    setBatchExecuting(true);
    setBatchError("");
    setBatchResult(null);
    try {
      const response = await fetch("/api/admin/users/credit-activation/batch/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true, previewToken: preview.previewToken }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || result.error || "Batch Credit Activation failed.");
      setBatchResult(result);
      setBatchPreview(null);
      setSelectedUserIds([]);
      await loadUsers();
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : "Batch Credit Activation failed.");
    } finally {
      setBatchExecuting(false);
    }
  }

  function toggleSelectedUser(userId: string) {
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  }

  async function activateCreditUsers(userIds: string[]) {
    if (activating || userIds.length === 0) return;

    const selectedUsers = data?.users.filter((user) => userIds.includes(user.id)) ?? [];
    const names = selectedUsers.map((user) => user.name).join(", ");
    const confirmation = window.confirm(
      `Confirm Credit Activation for ${userIds.length} user(s)?\\n\\n` +
      `Membership fee will be deducted from each Credit Wallet. ` +
      `Balances may become negative.\\n\\n${names}`,
    );

    if (!confirmation) return;

    setActivating(true);
    setActivationError("");
    setActivationMessage("");

    try {
      const response = await fetch("/api/admin/users/credit-activation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          userIds.length === 1 ? { userId: userIds[0] } : { userIds },
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to process Credit Activation.");
      }

      const failedResults = Array.isArray(result.results)
        ? result.results.filter((item: { ok: boolean }) => !item.ok)
        : [];

      setActivationMessage(result.message || "Credit Activation request completed.");
      if (failedResults.length > 0) {
        setActivationError(
          failedResults
            .map((item: { userId: string; error?: string }) =>
              `${item.userId}: ${item.error || "Activation failed"}`,
            )
            .join(" | "),
        );
      }

      setSelectedUserIds((current) =>
        current.filter((id) => !userIds.includes(id)),
      );
      await loadUsers();
    } catch (err) {
      setActivationError(
        err instanceof Error ? err.message : "Unable to process Credit Activation.",
      );
    } finally {
      setActivating(false);
    }
  }

  const stats = [
    {
      label: "Total Users",
      value: data?.counts.total ?? 0,
      icon: Users,
    },
    {
      label: "Active Users",
      value: data?.counts.active ?? 0,
      icon: UserCheck,
    },
    {
      label: "Inactive Users",
      value: data?.counts.inactive ?? 0,
      icon: UserX,
    },
  ];

  return (
    <div className="users-management-page space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm font-semibold text-blue-600">
            ADMINISTRATION
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Users Management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search, review and monitor registered platform users.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        {stats.map((item) => {
          const Icon = item.icon;

          return (
            <article
              key={item.label}
              className="users-stats-card rounded-2xl border p-5 shadow-lg"
            >
              <div className="flex items-center justify-between">
                <p className="users-stats-label text-sm font-semibold">
                  {item.label}
                </p>
                <Icon size={21} className="users-stats-icon" />
              </div>
              <p className="users-stats-value mt-3 text-3xl font-extrabold">
                {item.value.toLocaleString()}
              </p>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 via-amber-50 to-yellow-50 p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-5">
        <div className="grid gap-3 lg:grid-cols-[1fr_170px_170px_170px]">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, mobile or referral code..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <select
            value={role}
            onChange={(event) => changeFilter(setRole, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">All Roles</option>
            <option value="LEARNER">Learner</option>
            <option value="ADMIN">Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>

          <select
            value={status}
            onChange={(event) => changeFilter(setStatus, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">All Account Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            value={demo}
            onChange={(event) => changeFilter(setDemo, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">All Users</option>
            <option value="GENUINE">Genuine Users</option>
            <option value="DEMO">Demo Users</option>
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {activationMessage && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          {activationMessage}
        </div>
      )}
      {activationError && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {activationError}
        </div>
      )}

      {isSuperAdmin && batchError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{batchError}</div>}
      {isSuperAdmin && batchResult && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"><h3 className="font-extrabold">Batch Credit Activation completed</h3><p className="mt-2">Members activated: {batchResult.memberCount}</p><p>Fee per member: {batchResult.activationFeeInr}</p><p>Total wallet debit: {Number(batchResult.totalDebitInr).toLocaleString("en-IN")}</p><p>Activation records: {batchResult.activationCount} | Debit transactions: {batchResult.transactionCount}</p><p>Audit records: {batchResult.auditRecordCount}</p><p className="mt-2 font-semibold">Referral and milestone reward eligibility remains unchanged.</p></div>}
      {isSuperAdmin && batchPreview && <section className="rounded-2xl border border-orange-300 bg-white p-5 shadow-sm dark:border-purple-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Batch Credit Activation Preview</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Dry run only. No database records have been changed.</p></div><span className={`rounded-full px-3 py-1 text-xs font-extrabold ${batchPreview.eligible ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{batchPreview.eligible ? "ELIGIBLE" : "NOT ELIGIBLE"}</span></div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Eligible members</p><p className="mt-1 text-xl font-extrabold">{batchPreview.actual?.memberCount ?? 0} / {batchPreview.expected?.memberCount ?? 1650}</p></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Fee per member</p><p className="mt-1 text-xl font-extrabold">{batchPreview.actual?.activationFeeInr ?? 200}</p></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Total wallet debit</p><p className="mt-1 text-xl font-extrabold">{Number(batchPreview.actual?.totalDebitInr ?? 0).toLocaleString("en-IN")}</p></div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800"><p className="text-xs text-slate-500">Network levels</p><p className="mt-1 text-xl font-extrabold">{batchPreview.actual?.minNetworkLevel ?? "-"} - {batchPreview.actual?.maxNetworkLevel ?? "-"}</p></div>
        </div>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30"><p className="text-xs text-emerald-700 dark:text-emerald-300">Sufficient balance (200+)</p><p className="mt-1 text-xl font-extrabold text-emerald-700 dark:text-emerald-300">{batchPreview.balanceCheck?.sufficientBalanceCount ?? 0}</p></div>
          <div className="rounded-xl bg-red-50 p-3 dark:bg-red-950/30"><p className="text-xs text-red-700 dark:text-red-300">Insufficient balance</p><p className="mt-1 text-xl font-extrabold text-red-700 dark:text-red-300">{batchPreview.balanceCheck?.insufficientBalanceCount ?? 0}</p></div>
          <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-950/30"><p className="text-xs text-amber-700 dark:text-amber-300">Missing Credit Wallet</p><p className="mt-1 text-xl font-extrabold text-amber-700 dark:text-amber-300">{batchPreview.balanceCheck?.missingWalletCount ?? 0}</p></div>
        </div>
        <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{batchPreview.message}</p>
        {batchPreview.expiresAt && <p className="mt-2 text-xs text-slate-500">Preview expires: {new Date(batchPreview.expiresAt).toLocaleString()}</p>}
        <p className="mt-3 text-xs text-slate-500">Credit Activation does not trigger referral or milestone rewards. Existing Lifetime Membership eligibility remains unchanged.</p>
        {batchPreview.eligible && batchPreview.previewToken && <button type="button" onClick={() => void executeBatchCreditActivation()} disabled={batchExecuting || batchPreviewLoading} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3 text-sm font-extrabold text-white disabled:opacity-50 dark:from-pink-600 dark:to-purple-700">{batchExecuting ? "Executing Batch..." : "Confirm and Execute Batch Activation"}</button>}
      </section>}
      <section className="overflow-hidden rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 via-orange-50 to-amber-50 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 className="font-bold text-slate-900 dark:text-white">
            Registered Users
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {selectedUserIds.length > 0 && (
              <button
                type="button"
                disabled={activating}
                onClick={() => void activateCreditUsers(selectedUserIds)}
                className="fixed bottom-6 right-6 z-[100] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-5 py-3 text-sm font-extrabold text-white shadow-xl shadow-orange-700/30 transition-all duration-200 hover:scale-105 hover:from-orange-700 hover:to-amber-600 disabled:cursor-not-allowed disabled:opacity-50 dark:from-pink-600 dark:to-purple-700 dark:text-white dark:shadow-purple-900/40 dark:hover:from-pink-700 dark:hover:to-purple-800"
              >
                <Wallet size={14} />
                {activating ? "Activating..." : `Activate Selected (${selectedUserIds.length})`}
              </button>
            )}
            {isSuperAdmin && (<button type="button" onClick={() => void loadBatchPreview()} disabled={batchPreviewLoading || batchExecuting} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:from-orange-700 hover:to-amber-600 disabled:opacity-50 dark:from-pink-600 dark:to-purple-700">{batchPreviewLoading ? "Generating Preview..." : "Batch Activation Preview"}</button>)}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {data?.pagination.total ?? 0} records
            </span>
          </div>
        </div>

        {loading && !data ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Loading users...
          </div>
        ) : data?.users.length === 0 ? (
          <div className="p-12 text-center">
            <Users className="mx-auto mb-3 text-slate-400" size={32} />
            <p className="font-bold text-slate-800 dark:text-white">
              No users found
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Try changing your search or filters.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 pl-4 pr-1 md:hidden">{data?.users.map((user) => (<article key={user.id} className="min-w-0 rounded-xl border border-orange-200 bg-white p-3 shadow-sm dark:border-slate-700 dark:bg-slate-900"><div className="flex items-start justify-between gap-2"><div className="min-w-0"><a href={`/admin/users/${user.id}`} className="break-words font-bold text-orange-800 dark:text-orange-300">{user.name}</a><p className="mt-1 break-all text-[10px] text-slate-400">ID: {user.id}</p></div>{user.isDemo && <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800 dark:bg-amber-900 dark:text-amber-300">DEMO</span>}</div><div className="mt-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">{user.role.replaceAll("_"," ")}</span><span className={`text-xs font-bold ${user.isActive ? "text-emerald-600" : "text-red-500"}`}>{user.isActive ? "Active" : "Inactive"}</span></div><div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-700"><p className="flex min-w-0 items-center gap-2 break-all text-slate-600 dark:text-slate-300"><Mail size={13}/>{user.email || "No email"}</p><p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Phone size={13}/>{user.phoneE164 || "No mobile"}</p><p className="flex items-center gap-2 break-all text-slate-600 dark:text-slate-300"><Gift size={13}/>{user.referralCode || "N/A"} Ã‚Â· {user._count.referrals} referrals</p><p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><CreditCard size={13}/>{user._count.payments} Payments Ã‚Â· <span className={user.entitlement && !user.entitlement.revokedAt ? "font-bold text-emerald-600" : "text-slate-500"}>{user.entitlement ? user.entitlement.revokedAt ? "Revoked" : user.entitlement.source === "ADMIN" ? "Admin Grant" : "Payment Grant" : "Not granted"}</span></p><p className="font-semibold text-slate-700 dark:text-slate-300">Wallet: <span className={Number(user.creditWallet?.balance ?? "0") < 0 ? "text-red-600" : "text-emerald-600"}>{Number(user.creditWallet?.balance ?? "0").toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})}</span></p>{user.creditActivation ? <p className="text-emerald-600">Credit Given Ã‚Â· Fee: {user.creditActivation.currency} {Number(user.creditActivation.feeAmount).toLocaleString("en-IN")}</p> : user.isDemo ? <p className="text-slate-400">Not available for demo</p> : <label className="flex items-center gap-2 font-semibold text-amber-700 dark:text-amber-300"><input type="checkbox" checked={selectedUserIds.includes(user.id)} onChange={() => toggleSelectedUser(user.id)} disabled={activating} className="h-5 w-5 rounded"/>Select for Credit Activation</label>}<p className="flex items-center gap-2 text-slate-500"><CalendarDays size={13}/>{new Date(user.createdAt).toLocaleDateString()} Ã‚Â· {user.emailVerified ? "Email verified" : "Email not verified"}</p></div><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => void openCreditWallet(user)} className="flex-1 rounded-lg bg-gradient-to-r from-orange-700 to-amber-600 px-3 py-2 text-xs font-bold text-white dark:from-pink-600 dark:to-purple-700">Manage Credit</button>{user.isDemo && <button type="button" onClick={() => openConversion(user)} className="flex-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white">Convert to Genuine</button>}</div></article>))}</div>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-0 table-fixed text-left text-xs">
                <thead className="bg-gradient-to-r from-orange-100 via-amber-100 to-yellow-100 text-xs uppercase tracking-wide text-orange-950 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-2 py-3">User</th>

                    <th className="px-2 py-3">Referral</th>
                    <th className="px-2 py-3">Payment & Entitlement</th>
                    <th className="px-2 py-3">Credit Activation</th>
                    <th className="px-2 py-3">Registered</th>
                    <th className="px-2 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data?.users.map((user) => (
                    <tr key={user.id} className="hover:bg-orange-100/70 dark:hover:bg-slate-800/60">
                      <td className="px-2 py-3">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-slate-900 dark:text-white">
                          <a href={`/admin/users/${user.id}`} className="text-orange-800 underline-offset-2 hover:text-orange-950 hover:underline dark:text-orange-300 dark:hover:text-orange-200 dark:text-blue-400 dark:hover:text-blue-300" title="View user details">{user.name}</a>
                          {user.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">DEMO</span>}
                        </p>
                        {user.isDemo && user.demoBatchId && (
                          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">Batch: {user.demoBatchId}</p>
                        )}
                        <p className="mt-1 text-xs text-slate-400">
                          ID: {user.id}
                        </p>
                        <p className="mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"><Mail size={13}/> {user.email || "No email"}</p>
                        <p className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"><Phone size={13}/> {user.phoneE164 || "No mobile"}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">{user.role.replaceAll("_", " ")}</span>
                          <span className={`text-xs font-bold ${user.isActive ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"}`}>{user.isActive ? "Active" : "Inactive"}</span>
                        </div>
                      </td>



                      <td className="px-2 py-3">
                        <p className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                          <Gift size={14} />
                          {user.referralCode || "N/A"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {user._count.referrals} referrals
                        </p>
                      </td>

                      <td className="px-2 py-3">
                        <div className="space-y-2">
                          <p className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300"><CreditCard size={15} /> {user._count.payments} Payments</p>
                          <span className={`text-xs font-bold ${user.entitlement && !user.entitlement.revokedAt ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400"}`}>{user.entitlement ? user.entitlement.revokedAt ? "Revoked" : user.entitlement.source === "ADMIN" ? "Admin Grant" : "Payment Grant" : "Not granted"}</span>
                        </div>
                      </td>

                      <td className="px-2 py-3">
                        <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Wallet: <span className={Number(user.creditWallet?.balance ?? "0") < 0 ? "font-extrabold text-red-600 dark:text-red-400" : "font-extrabold text-emerald-600 dark:text-emerald-400"}>{"\u20B9"}{Number(user.creditWallet?.balance ?? "0").toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                        {user.creditActivation ? (
                          <div className="space-y-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              <CheckCircle2 size={13} /> Credit Given
                            </span>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Fee: {user.creditActivation.currency} {Number(user.creditActivation.feeAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </p>
                            <p className="text-xs text-slate-400">
                              {new Date(user.creditActivation.activatedAt).toLocaleDateString()}
                            </p>
                          </div>
                        ) : user.isDemo ? (
                          <span className="text-xs text-slate-400">Not available for demo</span>
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 w-full">
                            <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">No Credit Given</span>
                            <input
                                type="checkbox"
                                checked={selectedUserIds.includes(user.id)}
                                onChange={() => toggleSelectedUser(user.id)}
                                disabled={activating}
                                aria-label={`Select ${user.name} for Credit Activation`}
                                className="h-6 w-6 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                              />
                          </div>
                        )}
                      </td>

                      <td className="px-2 py-3">
                        <p className="flex items-center gap-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          <CalendarDays size={14} />
                          {new Date(user.createdAt).toLocaleDateString()}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {user.emailVerified ? "Email verified" : "Email not verified"}
                        </p>
                      </td>
                      <td className="px-2 py-3">
                        <div className="flex flex-col items-start gap-2">
                          <button type="button" onClick={() => void openCreditWallet(user)} className="whitespace-nowrap rounded-lg bg-gradient-to-r from-orange-700 via-orange-600 to-amber-700 px-3 py-2 text-xs font-extrabold text-white shadow-lg shadow-orange-700/30 transition-all duration-200 hover:from-orange-800 hover:via-orange-700 hover:to-amber-800 hover:shadow-xl dark:bg-gradient-to-r dark:from-pink-600 dark:via-fuchsia-700 dark:to-purple-800 dark:text-white dark:shadow-purple-500/40 dark:hover:from-pink-700 dark:hover:via-fuchsia-800 dark:hover:to-purple-900">
                            Manage Credit
                          </button>
                          {user.isDemo && (
                          <button type="button" onClick={() => openConversion(user)} className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700">
                            Convert to Genuine
                          </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Page {data?.pagination.page ?? 1} of {data?.pagination.totalPages ?? 1}
                {" | "}25 users per page
              </p>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Previous page"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  disabled={page >= (data?.pagination.totalPages ?? 1) || loading}
                  onClick={() => setPage((value) => value + 1)}
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  aria-label="Next page"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
      {creditUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3">
          <div className="my-6 max-h-[95vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-orange-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900 sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Manage Credit Wallet</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{creditUser.username && creditUser.username !== creditUser.name ? `${creditUser.name} Ã‚Â· ${creditUser.username}` : creditUser.name || creditUser.username || creditUser.id}</p>
              </div>
              <button type="button" onClick={() => !creditSaving && setCreditUser(null)} disabled={creditSaving} className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">Close</button>
            </div>

            <div className="mb-5 rounded-xl border border-orange-200 bg-orange-50 p-4 dark:border-slate-700 dark:bg-slate-800">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Current Credit Wallet Balance</p>
              <p className={`mt-1 text-3xl font-extrabold ${Number(creditWalletData?.balance ?? "0") < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                {"\u20B9"}{Number(creditWalletData?.balance ?? "0").toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Negative balance represents the outstanding amount to be repaid.</p>
            </div>

            <form onSubmit={submitCreditEntry} className="mb-6 space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="font-bold text-slate-900 dark:text-white">Add Wallet Entry</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Entry Type
                  <select value={creditForm.action} onChange={(e) => setCreditForm((v) => ({ ...v, action: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                    <option value="DEBIT">Debit (deduct amount)</option>
                    <option value="REPAYMENT">Repayment (receive amount)</option>
                  </select>
                </label>
                <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Amount (INR)
                  <input required type="number" min="0.01" step="0.01" value={creditForm.amount} onChange={(e) => setCreditForm((v) => ({ ...v, amount: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Enter amount" />
                </label>
                {creditForm.action === "REPAYMENT" && (
                  <>
                    <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Payment Mode
                      <select value={creditForm.paymentMode} onChange={(e) => setCreditForm((v) => ({ ...v, paymentMode: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                        <option value="BANK">Bank Transfer</option>
                        <option value="UPI">UPI</option>
                        <option value="CASH">Cash</option>
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">UTR Number {creditForm.paymentMode === "CASH" ? "(optional)" : "(required)"}
                      <input required={creditForm.paymentMode !== "CASH"} value={creditForm.utrNumber} onChange={(e) => setCreditForm((v) => ({ ...v, utrNumber: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Enter UTR / transaction reference" />
                    </label>
                  </>
                )}
              </div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Reason / Description
                <textarea required maxLength={500} value={creditForm.description} onChange={(e) => setCreditForm((v) => ({ ...v, description: e.target.value }))} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800 dark:text-white" placeholder="Enter reason for debit or repayment" />
              </label>
              {creditError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{creditError}</p>}
              {creditMessage && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{creditMessage}</p>}
              <div className="flex justify-end">
                <button type="submit" disabled={creditSaving || creditLoading} className="rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50">{creditSaving ? "Saving..." : creditForm.action === "DEBIT" ? "Save Debit Entry" : "Record Repayment"}</button>
              </div>
            </form>

            <div>
              <h3 className="mb-3 font-bold text-slate-900 dark:text-white">Credit Wallet Transaction History</h3>
              {creditLoading ? <p className="py-5 text-center text-sm text-slate-500">Loading transactions...</p> : !creditWalletData?.transactions.length ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800">No wallet entries found.</p> : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full min-w-[760px] text-left text-xs">
                    <thead className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><tr><th className="p-3">Date</th><th className="p-3">Type</th><th className="p-3">Description</th><th className="p-3">Mode / UTR</th><th className="p-3">Amount</th><th className="p-3">Balance After</th></tr></thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {creditWalletData.transactions.map((entry: { id: string; createdAt: string | Date; type: string; description: string; paymentMode: string | null; utrNumber: string | null; amount: string | number; balanceAfter: string | number }) => (
                        <tr key={entry.id}>
                          <td className="whitespace-nowrap p-3">{new Date(entry.createdAt).toLocaleString("en-IN")}</td>
                          <td className="p-3 font-semibold">{entry.type.replaceAll("_", " ")}</td>
                          <td className="p-3">{entry.description}</td>
                          <td className="p-3">{entry.paymentMode || "\u2014"}{entry.utrNumber ? <span className="block text-slate-500">UTR: {entry.utrNumber}</span> : null}</td>
                          <td className={`whitespace-nowrap p-3 font-extrabold ${Number(entry.amount) < 0 ? "text-red-600" : "text-emerald-600"}`}>{Number(entry.amount) < 0 ? "\u2212" : "+"}{"\u20B9"}{Math.abs(Number(entry.amount)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="whitespace-nowrap p-3 font-semibold">{"\u20B9"}{Number(entry.balanceAfter).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {conversionUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div className="my-8 w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Convert Demo to Genuine Account</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Existing User ID: {conversionUser.id}</p>
              </div>
              <button type="button" onClick={() => !converting && setConversionUser(null)} disabled={converting} className="rounded-lg px-3 py-1 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800">Close</button>
            </div>
            <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              This updates the existing account. The User ID, historical records, referral relationship and demo batch history are retained. No new account or referral placement will be created.
            </div>
            <form onSubmit={submitConversion} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Full name (optional)
                  <input value={conversionForm.name} onChange={(e) => setConversionForm((v) => ({ ...v, name: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Username (1-9 lowercase letters/numbers)
                  <input required maxLength={9} pattern="[a-z0-9]{1,9}" value={conversionForm.username} onChange={(e) => setConversionForm((v) => ({ ...v, username: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 9) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email address
                  <input type="email" required={conversionForm.countryCode !== "+91"} value={conversionForm.email} onChange={(e) => setConversionForm((v) => ({ ...v, email: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Optional for Indian users; required internationally.</span>
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Country / Region
                  <select required value={callingCountries.find((country) => country.code === conversionForm.countryCode)?.country ?? "IN"} onChange={(e) => setConversionForm((v) => { const selected = callingCountries.find((country) => country.country === e.target.value); if (!selected) return v; const oldCode = v.countryCode; const national = v.phoneE164.startsWith(oldCode) ? v.phoneE164.slice(oldCode.length) : v.phoneE164.replace(/^\+/, ""); return { ...v, countryCode: selected.code, phoneE164: national ? selected.code + national : "" }; })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white">{callingCountries.map((country) => <option key={country.country} value={country.country}>{country.name} ({country.code})</option>)}</select>
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Mobile number (E.164 format)
                  <input required type="tel" inputMode="numeric" value={conversionForm.phoneE164.startsWith(conversionForm.countryCode) ? conversionForm.phoneE164.slice(conversionForm.countryCode.length) : conversionForm.phoneE164.replace(/^\+/, "")} onChange={(e) => setConversionForm((v) => { const digits = e.target.value.replace(/\D/g, ""); return { ...v, phoneE164: digits ? v.countryCode + digits : "" }; })} placeholder="9876543210" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Postal code
                  <input required value={conversionForm.postalCode} onChange={(e) => setConversionForm((v) => ({ ...v, postalCode: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
              </div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">New password (minimum 8 characters)
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={conversionForm.password} onChange={(e) => setConversionForm((v) => ({ ...v, password: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-orange-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
              <p className="text-xs text-amber-700 dark:text-amber-300">The password is not sent by email, SMS or WhatsApp. The administrator must communicate it securely to the user.</p>
              {conversionError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{conversionError}</p>}
              <div className="flex flex-wrap justify-end gap-3 pt-2">
                <button type="button" disabled={converting} onClick={() => setConversionUser(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Cancel</button>
                <button type="submit" disabled={converting} className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{converting ? "Converting..." : "Confirm Conversion"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

