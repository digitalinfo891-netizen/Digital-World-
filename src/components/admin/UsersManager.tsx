"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Search, Users, UserCheck, UserX, RefreshCw,
  ChevronLeft, ChevronRight, ShieldCheck, Mail,
  Phone, CalendarDays, Gift, CreditCard,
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
  entitlement: {
    id: string;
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

export default function UsersManager() {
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
              className="rounded-2xl border border-blue-400/20 bg-gradient-to-br from-blue-700 to-blue-950 p-5 text-white shadow-lg shadow-blue-950/10"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-blue-100">
                  {item.label}
                </p>
                <Icon size={21} className="text-blue-200" />
              </div>
              <p className="mt-3 text-3xl font-extrabold">
                {item.value.toLocaleString()}
              </p>
            </article>
          );
        })}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-5">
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
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <select
            value={role}
            onChange={(event) => changeFilter(setRole, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">All Roles</option>
            <option value="LEARNER">Learner</option>
            <option value="ADMIN">Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
          </select>

          <select
            value={status}
            onChange={(event) => changeFilter(setStatus, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="ALL">All Account Status</option>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
          </select>
          <select
            value={demo}
            onChange={(event) => changeFilter(setDemo, event.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <h2 className="font-bold text-slate-900 dark:text-white">
            Registered Users
          </h2>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {data?.pagination.total ?? 0} records
          </span>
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
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-4">User</th>
                    <th className="px-5 py-4">Contact</th>
                    <th className="px-5 py-4">Role / Status</th>
                    <th className="px-5 py-4">Referral</th>
                    <th className="px-5 py-4">Payments</th>
                    <th className="px-5 py-4">Entitlement</th>
                    <th className="px-5 py-4">Registered</th>
                    <th className="px-5 py-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data?.users.map((user) => (
                    <tr key={user.id} className="hover:bg-blue-50/50 dark:hover:bg-slate-800/60">
                      <td className="px-5 py-4">
                        <p className="flex flex-wrap items-center gap-2 font-bold text-slate-900 dark:text-white">
                          <a href={`/admin/users/${user.id}`} className="text-blue-700 underline-offset-2 hover:text-blue-900 hover:underline dark:text-blue-400 dark:hover:text-blue-300" title="View user details">{user.name}</a>
                          {user.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">DEMO</span>}
                        </p>
                        {user.isDemo && user.demoBatchId && (
                          <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">Batch: {user.demoBatchId}</p>
                        )}
                        <p className="mt-1 text-xs text-slate-400">
                          ID: {user.id}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <Mail size={14} />
                          {user.email || "No email"}
                        </p>
                        <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                          <Phone size={13} />
                          {user.phoneE164 || "No mobile"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                          {user.role.replaceAll("_", " ")}
                        </span>
                        <p className={`mt-2 text-xs font-bold ${user.isActive ? "text-emerald-600" : "text-red-500"}`}>
                          {user.isActive ? "Active" : "Inactive"}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                          <Gift size={14} />
                          {user.referralCode || "N/A"}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {user._count.referrals} referrals
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                          <CreditCard size={15} />
                          {user._count.payments}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className={`text-xs font-bold ${user.entitlement && !user.entitlement.revokedAt ? "text-emerald-600" : "text-slate-500"}`}>
                          {user.entitlement
                            ? user.entitlement.revokedAt
                              ? "Revoked"
                              : "Granted"
                            : "Not granted"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <p className="flex items-center gap-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          <CalendarDays size={14} />
                          {new Date(user.createdAt).toLocaleDateString()}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          {user.emailVerified ? "Email verified" : "Email not verified"}
                        </p>
                      </td>
                      <td className="px-5 py-4">
                        {user.isDemo && (
                          <button type="button" onClick={() => openConversion(user)} className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700">
                            Convert to Genuine
                          </button>
                        )}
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
                  <input value={conversionForm.name} onChange={(e) => setConversionForm((v) => ({ ...v, name: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Username (1-9 lowercase letters/numbers)
                  <input required maxLength={9} pattern="[a-z0-9]{1,9}" value={conversionForm.username} onChange={(e) => setConversionForm((v) => ({ ...v, username: e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 9) }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Email address
                  <input type="email" required={conversionForm.countryCode !== "+91"} value={conversionForm.email} onChange={(e) => setConversionForm((v) => ({ ...v, email: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                  <span className="mt-1 block text-xs font-normal text-slate-500">Optional for Indian users; required internationally.</span>
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Country / Region
                  <select required value={callingCountries.find((country) => country.code === conversionForm.countryCode)?.country ?? "IN"} onChange={(e) => setConversionForm((v) => { const selected = callingCountries.find((country) => country.country === e.target.value); if (!selected) return v; const oldCode = v.countryCode; const national = v.phoneE164.startsWith(oldCode) ? v.phoneE164.slice(oldCode.length) : v.phoneE164.replace(/^\+/, ""); return { ...v, countryCode: selected.code, phoneE164: national ? selected.code + national : "" }; })} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white">{callingCountries.map((country) => <option key={country.country} value={country.country}>{country.name} ({country.code})</option>)}</select>
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Mobile number (E.164 format)
                  <input required type="tel" inputMode="numeric" value={conversionForm.phoneE164.startsWith(conversionForm.countryCode) ? conversionForm.phoneE164.slice(conversionForm.countryCode.length) : conversionForm.phoneE164.replace(/^\+/, "")} onChange={(e) => setConversionForm((v) => { const digits = e.target.value.replace(/\D/g, ""); return { ...v, phoneE164: digits ? v.countryCode + digits : "" }; })} placeholder="9876543210" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Postal code
                  <input required value={conversionForm.postalCode} onChange={(e) => setConversionForm((v) => ({ ...v, postalCode: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
                </label>
              </div>
              <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300">New password (minimum 8 characters)
                <input required type="password" minLength={8} maxLength={128} autoComplete="new-password" value={conversionForm.password} onChange={(e) => setConversionForm((v) => ({ ...v, password: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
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

