"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft, User, Mail, Phone, Calendar, ShieldCheck, Users,
  CreditCard, Wallet, RefreshCw, AlertCircle, CheckCircle, XCircle,
  Clock, ExternalLink, Network, Landmark, Gift, Receipt,
  Plane, ArrowUpCircle, Sparkles,
} from "lucide-react";

type Row = Record<string, any>;
type Payment = {
  id: string; method: string; status: string; amount: string | number;
  currency: string; network: string | null; transactionRef: string | null;
  providerReference: string | null; proofUrl: string | null;
  createdAt: string; verifiedAt: string | null;
};
type Referral = {
  id: string; name: string; email: string | null; referralCode: string | null;
  isActive: boolean; createdAt: string;
};
type Profile = {
  id: string; name: string; username?: string | null; email: string | null;
  countryCode: string | null; phoneE164: string | null; postalCode: string | null;
  role: string; emailVerified: string | null; isActive: boolean; canPayWithUsdt: boolean;
  referralCode: string | null; referredById: string | null; createdAt: string;
  updatedAt: string; termsAccepted?: boolean; termsAcceptedAt?: string | null;
  termsVersion?: string | null; isDemo?: boolean; demoCreatedAt?: string | null;
  demoConvertedAt?: string | null;
  referrer: { id: string; name: string; referralCode: string | null } | null;
  referrals: Referral[];
  entitlement: { id: string; paymentId: string | null; source: "PAYMENT" | "ADMIN"; grantedById: string | null; grantedAt: string; revokedAt: string | null; reason: string | null } | null;
  payments: Payment[]; confirmedPaymentsCount: number; _count: { payments: number; referrals: number };
  walletSummary?: {
    reward: string;
    tour: string | null;
    upgrade: string;
    aiCommunity: string | null;
    spillEntry: string;
    credit: string;
    creditUnvaluedAssets: string[];
    total: string;
  };
  usdt?: {
    network: string; wallet: Row | null;
    balance: { totalCredited: string; totalWithdrawn: string; pendingAndApprovedWithdrawals: string; ledgerBalance: string; availableBalance: string };
    ledger: Row[]; conversions: Row[]; withdrawals: Row[];
  };
  rewards?: { ledger: Row[]; redemptions: Row[] };
  loans?: { wallets: Row[]; transactions: Row[]; repayments: Row[]; disbursements: Row[]; rewardCredits: Row[] };
  upgrade?: { wallet: Row | null; transactions: Row[] };
  milestones?: Row[]; binary?: Row | null;
};

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}
function money(value: string | number | null | undefined, currency = "Reward") {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return `${currency} ${Number.isFinite(n) ? n.toFixed(2) : value}`;
}
function amountOnly(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return "—";
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(2) : String(value);
}
function short(value: unknown, max = 34) {
  if (value === null || value === undefined || value === "") return "—";
  const s = String(value);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}
function StatusBadge({ active }: { active: boolean }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${active ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-800 dark:text-white" : "bg-red-100 text-red-900 dark:bg-red-800 dark:text-white"}`}>
    {active ? <CheckCircle size={13} /> : <XCircle size={13} />}{active ? "Active" : "Inactive"}
  </span>;
}
function PaymentBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    VERIFIED: "bg-emerald-100 text-emerald-900 dark:bg-emerald-800 dark:text-white",
    APPROVED: "bg-emerald-100 text-emerald-900 dark:bg-emerald-800 dark:text-white",
    COMPLETED: "bg-emerald-100 text-emerald-900 dark:bg-emerald-800 dark:text-white",
    REJECTED: "bg-red-100 text-red-900 dark:bg-red-800 dark:text-white",
    FAILED: "bg-red-100 text-red-900 dark:bg-red-800 dark:text-white",
    PENDING: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${styles[status.toUpperCase()] || "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200"}`}>{status || "—"}</span>;
}
function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return <div className="flex min-w-0 items-start gap-3">
    <div className="rounded-lg bg-blue-50 p-2 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"><Icon size={17} /></div>
    <div className="min-w-0"><p className="text-xs text-slate-600 dark:text-slate-300">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-950 dark:text-white">{value}</p></div>
  </div>;
}
function Section({ title, icon: Icon, children, subtitle }: { title: string; icon: React.ElementType; children: React.ReactNode; subtitle?: string }) {
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-600 dark:bg-slate-800">
    <div className="border-b border-gray-200 p-5 dark:border-gray-700"><h3 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white"><Icon size={19} />{title}</h3>{subtitle && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>}</div>
    <div className="p-5">{children}</div>
  </section>;
}
function Empty({ children = "No records found." }: { children?: React.ReactNode }) {
  return <p className="rounded-xl bg-slate-100 p-5 text-center text-sm text-slate-700 dark:bg-slate-700 dark:text-slate-200">{children}</p>;
}
function DataTable({ rows, columns }: { rows: Row[]; columns: { label: string; render: (row: Row) => React.ReactNode }[] }) {
  if (!rows?.length) return <Empty />;
  return <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
    <thead className="bg-gray-50 text-xs uppercase text-gray-500 dark:bg-gray-800 dark:text-gray-400"><tr>{columns.map(c => <th key={c.label} className="px-4 py-3">{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((row, i) => <tr key={row.id || i} className="border-t border-gray-100 dark:border-gray-800">{columns.map(c => <td key={c.label} className="px-4 py-3 align-top text-slate-800 dark:text-slate-100">{c.render(row)}</td>)}</tr>)}</tbody>
  </table></div>;
}
function Metric({ label, value, icon: Icon }: { label: string; value: React.ReactNode; icon: React.ElementType }) {
  return <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900"><div className="flex items-center justify-between"><p className="text-sm text-slate-600 dark:text-slate-300">{label}</p><Icon className="text-blue-600 dark:text-blue-400" size={20} /></div><p className="mt-3 text-2xl font-bold text-gray-900 dark:text-white">{value}</p></article>;
}

export default function UserProfilePage() {
  const params = useParams<{ id: string }>();
  const userId = params.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [permissionSaving, setPermissionSaving] = useState(false);
  const [permissionError, setPermissionError] = useState("");
  const loadProfile = useCallback(async () => {
    if (!userId) return;
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load user profile.");
      setProfile(data.user as Profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally { setLoading(false); }
  }, [userId]);
  useEffect(() => { void loadProfile(); }, [loadProfile]);

  const updateUsdtPermission = async () => {
    if (!profile || permissionSaving) return;
    const nextValue = !profile.canPayWithUsdt;
    setPermissionSaving(true);
    setPermissionError("");
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ canPayWithUsdt: nextValue }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update USDT permission.");
      setProfile(current => current ? { ...current, canPayWithUsdt: data.canPayWithUsdt } : current);
    } catch (err) {
      setPermissionError(err instanceof Error ? err.message : "Unable to update USDT permission.");
    } finally {
      setPermissionSaving(false);
    }
  };

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center"><div className="flex items-center gap-3 text-gray-600 dark:text-gray-300"><RefreshCw className="animate-spin" size={22} />Loading user profile...</div></div>;
  if (error || !profile) return <div className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900 dark:bg-red-950/30"><div className="flex items-center gap-3 text-red-700 dark:text-red-400"><AlertCircle size={22} /><p>{error || "User not found."}</p></div><button onClick={loadProfile} className="mt-4 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white">Try again</button></div>;

  const usdt = profile.usdt;
  const loans = profile.loans;
  const binary = profile.binary;

  return <div className="users-management-page space-y-6 pb-10">
    <div className="flex flex-wrap items-center justify-between gap-4"><div>
      <Link href="/admin/users" className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"><ArrowLeft size={16} />Back to Users</Link>
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">User Profile</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Complete account, wallet, reward, loan and network details — read only</p>
    </div><button onClick={loadProfile} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-950 shadow-sm hover:bg-white dark:border-slate-500 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600"><RefreshCw size={16} />Refresh</button></div>

    <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-900"><div className="flex flex-wrap items-center gap-5">
      <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-3xl font-bold text-white">{profile.name?.charAt(0)?.toUpperCase() || "U"}</div>
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-3"><h2 className="text-xl font-bold text-gray-900 dark:text-white">{profile.name}</h2><StatusBadge active={profile.isActive} />{profile.isDemo && <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">Demo account</span>}</div>
        <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-300">{profile.email || "No email registered"}</p><div className="mt-3 flex flex-wrap gap-2"><span className="rounded-lg bg-blue-100 px-3 py-1 text-xs font-bold text-blue-950 dark:bg-blue-700 dark:text-white">{profile.role}</span>{profile.referralCode && <span className="rounded-lg bg-purple-100 px-3 py-1 text-xs font-bold text-purple-950 dark:bg-purple-700 dark:text-white">Referral: {profile.referralCode}</span>}{profile.username && <span className="rounded-lg bg-slate-200 px-3 py-1 text-xs font-bold text-slate-950 dark:bg-slate-600 dark:text-white">@{profile.username}</span>}</div>
      </div>
    </div></section>

    <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Metric label="Total Payments" value={profile.confirmedPaymentsCount} icon={CreditCard} />
      <Metric label="Total Referrals" value={profile._count.referrals} icon={Users} />
      <Metric label="Total Wallet Balance" value={amountOnly(profile.walletSummary?.total)} icon={Wallet} />
      <Metric label="Account Status" value={profile.isActive ? "Active" : "Inactive"} icon={ShieldCheck} />
    </section>

    <Section title="Personal Information" icon={User}><div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <InfoItem icon={User} label="Full Name" value={profile.name} /><InfoItem icon={Mail} label="Email Address" value={profile.email || "Not provided"} /><InfoItem icon={Phone} label="Phone Number" value={profile.phoneE164 || "Not provided"} />
      <InfoItem icon={Wallet} label="Country Code" value={profile.countryCode || "—"} /><InfoItem icon={User} label="Postal Code" value={profile.postalCode || "—"} /><InfoItem icon={Calendar} label="Registered On" value={formatDate(profile.createdAt)} />
      <InfoItem icon={Calendar} label="Last Updated" value={formatDate(profile.updatedAt)} /><InfoItem icon={ShieldCheck} label="Email Verification" value={profile.emailVerified ? formatDate(profile.emailVerified) : "Not verified"} /><InfoItem icon={ShieldCheck} label="User Role" value={profile.role} />
      <InfoItem icon={CheckCircle} label="Terms Accepted" value={profile.termsAccepted ? "Yes" : "No"} /><InfoItem icon={Calendar} label="Terms Accepted On" value={formatDate(profile.termsAcceptedAt)} /><InfoItem icon={Receipt} label="Terms Version" value={profile.termsVersion || "—"} />
      {profile.isDemo && <InfoItem icon={Calendar} label="Demo Created" value={formatDate(profile.demoCreatedAt)} />}{profile.demoConvertedAt && <InfoItem icon={CheckCircle} label="Demo Converted" value={formatDate(profile.demoConvertedAt)} />}
    </div></Section>

    <Section title="Referral Information" icon={Users}><div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="rounded-xl bg-slate-100 p-4 dark:bg-slate-700"><p className="text-xs text-slate-600 dark:text-slate-300">Referral Code</p><p className="mt-2 font-bold text-gray-900 dark:text-white">{profile.referralCode || "Not assigned"}</p></div>
      <div className="rounded-xl bg-slate-100 p-4 dark:bg-slate-700"><p className="text-xs text-slate-600 dark:text-slate-300">Referred By</p>{profile.referrer ? <Link href={`/admin/users/${profile.referrer.id}`} className="mt-2 inline-block font-bold text-blue-600 hover:underline dark:text-blue-400">{profile.referrer.name}</Link> : <p className="mt-2 font-bold text-gray-900 dark:text-white">Direct Registration</p>}</div>
    </div><div className="mb-3 flex items-center justify-between gap-3"><h4 className="font-semibold text-slate-950 dark:text-white">Latest Referred Users ({profile._count.referrals})</h4><Link href={`/admin/users/${profile.id}/referrals`} className="text-sm font-semibold text-blue-600 hover:underline dark:text-blue-400">View referral details</Link></div>
      <DataTable rows={profile.referrals} columns={[
        { label: "Name", render: r => <Link href={`/admin/users/${r.id}`} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">{r.name}</Link> },
        { label: "Email", render: r => r.email || "—" }, { label: "Referral Code", render: r => r.referralCode || "—" },
        { label: "Status", render: r => <StatusBadge active={r.isActive} /> }, { label: "Registered", render: r => formatDate(r.createdAt) },
      ]} />
    </Section>

    <Section title="Access Entitlement" icon={ShieldCheck}>{profile.entitlement ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <InfoItem icon={CheckCircle} label="Granted On" value={formatDate(profile.entitlement.grantedAt)} /><InfoItem icon={profile.entitlement.revokedAt ? XCircle : CheckCircle} label="Entitlement Status" value={profile.entitlement.revokedAt ? "Revoked" : "Active"} />
      <InfoItem icon={ShieldCheck} label="Grant Type" value={profile.entitlement.source === "ADMIN" ? "Admin Grant" : "Payment Grant"} /><InfoItem icon={CreditCard} label="Payment ID" value={profile.entitlement.paymentId || "Not applicable — Admin Grant"} /><InfoItem icon={Clock} label="Revoked On" value={formatDate(profile.entitlement.revokedAt)} /><InfoItem icon={AlertCircle} label="Reason" value={profile.entitlement.reason || "—"} />
    </div> : <Empty>No entitlement has been assigned to this user.</Empty>}</Section>

    <Section title="USDT Payment Permission" icon={CreditCard} subtitle="Individual permission applies only when the global USDT payment setting is enabled.">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-semibold text-gray-900 dark:text-white">Individual USDT Payment Access</p>
          <div className="mt-2"><StatusBadge active={profile.canPayWithUsdt} /></div>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Disabled by default. Enabling this permission does not override the global USDT payment switch.</p>
        </div>
        <button type="button" onClick={updateUsdtPermission} disabled={permissionSaving} className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">{permissionSaving ? "Saving..." : profile.canPayWithUsdt ? "Disable USDT Payment" : "Enable USDT Payment"}</button>
      </div>
      {permissionError && <p role="alert" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">{permissionError}</p>}
    </Section>

    <Section title={`Payment History (${profile._count.payments})`} icon={CreditCard} subtitle="Latest payment records for this user"><DataTable rows={profile.payments} columns={[
      { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Amount", render: r => money(r.amount, r.currency || "") },
      { label: "Method", render: r => `${r.method}${r.network ? ` (${r.network})` : ""}` },
      { label: "Transaction Reference", render: r => <span title={r.transactionRef || r.providerReference || ""}>{short(r.transactionRef || r.providerReference)}</span> },
      { label: "Status", render: r => <PaymentBadge status={r.status} /> },
      { label: "Proof", render: r => r.proofUrl ? <a href={r.proofUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400">View <ExternalLink size={13} /></a> : "—" },
    ]} /></Section>

    <Section title="Wallet Summary" icon={Wallet} subtitle="All configured wallet balances are displayed as equivalent amounts. Tour and AI Community are not configured.">
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <Metric label="Reward" value={amountOnly(profile.walletSummary?.reward)} icon={Gift} />
        <Metric label="Tour" value={profile.walletSummary?.tour == null ? "Not configured" : amountOnly(profile.walletSummary?.tour)} icon={Plane} />
        <Metric label="Upgrade" value={amountOnly(profile.walletSummary?.upgrade)} icon={ArrowUpCircle} />
        <Metric label="AI Community" value={profile.walletSummary?.aiCommunity == null ? "Not configured" : money(profile.walletSummary.aiCommunity, "USDT")} icon={Sparkles} />
        <Metric label="Spill Entry" value={amountOnly(profile.walletSummary?.spillEntry)} icon={Receipt} />
        <Metric
          label="Credit"
          value={
            <span className="text-gray-900 dark:!text-white">
              {amountOnly(profile.walletSummary?.credit)}
              {!!profile.walletSummary?.creditUnvaluedAssets?.length && (
                <span className="mt-1 block text-xs font-medium text-amber-600 dark:text-amber-400">
                  Unvalued assets: {profile.walletSummary.creditUnvaluedAssets.join(", ")}
                </span>
              )}
            </span>
          }
          icon={Landmark}
        />
        <Metric label="Total Wallet Balance" value={amountOnly(profile.walletSummary?.total)} icon={Wallet} />
      </div>
      <div className="mb-5 rounded-xl bg-slate-100 p-4 dark:bg-slate-700"><h4 className="mb-2 font-semibold text-gray-900 dark:text-white">Registered Reward Wallet</h4>
        {usdt?.wallet ? <div className="grid gap-3 sm:grid-cols-2"><InfoItem icon={Wallet} label="Network" value={usdt.wallet.network || usdt.network || "—"} /><InfoItem icon={ShieldCheck} label="Wallet Status" value={usdt.wallet.isActive ? "Active" : "Inactive"} /><InfoItem icon={Receipt} label="Wallet Address" value={usdt.wallet.address || "—"} /><InfoItem icon={Calendar} label="Last Updated" value={formatDate(usdt.wallet.updatedAt)} /></div> : <p className="text-sm text-slate-600 dark:text-slate-300">No Reward wallet registered.</p>}
      </div><h4 className="mb-3 font-semibold text-gray-900 dark:text-white">Reward Ledger</h4><DataTable rows={usdt?.ledger || []} columns={[
        { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Amount", render: r => money(r.amount, "Reward") }, { label: "Type", render: r => r.type || "—" },
        { label: "Description", render: r => (r.description || "—").replaceAll("USDT", "Reward") }, { label: "Reference", render: r => short(r.conversionId || r.withdrawalId || r.milestoneRewardId) },
      ]} />
    </Section>

    <Section title="Reward Conversion History" icon={RefreshCw}><DataTable rows={usdt?.conversions || []} columns={[
      { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Reward Amount", render: r => money(r.usdtAmount, "Reward") },
      { label: "Category", render: r => r.category || "—" }, { label: "Status", render: r => <PaymentBadge status={r.status} /> }, { label: "Conversion ID", render: r => short(r.id) },
    ]} /></Section>

    <Section title="Reward Withdrawal History" icon={Wallet}><DataTable rows={usdt?.withdrawals || []} columns={[
      { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Amount", render: r => money(r.amount) }, { label: "Network", render: r => r.network || "—" },
      { label: "Wallet Address", render: r => short(r.walletAddress, 28) }, { label: "Status", render: r => <PaymentBadge status={r.status} /> },
      { label: "Transaction Hash", render: r => short(r.transactionHash, 28) }, { label: "Completed", render: r => formatDate(r.completedAt) },
    ]} /></Section>

    <Section title="Reward Ledger" icon={Gift} subtitle="Reward values are displayed only as Reward equivalents (100 reward points = 1 Reward)."><DataTable rows={profile.rewards?.ledger || []} columns={[
      { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Reward Equivalent", render: r => money(r.usdtEquivalent) }, { label: "Type", render: r => r.type || "—" },
      { label: "Description", render: r => r.description || "—" }, { label: "Referral Level", render: r => r.referralLevel ?? "—" }, { label: "Component", render: r => r.referralComponent || "—" },
      { label: "Related User", render: r => r.referredUserId ? short(r.referredUserId) : "—" },
    ]} /></Section>

    <Section title="Reward Redemptions" icon={Gift} subtitle="Requested reward values are shown as Reward equivalents, never raw points."><DataTable rows={profile.rewards?.redemptions || []} columns={[
      { label: "Requested", render: r => formatDate(r.createdAt) }, { label: "Reward Equivalent", render: r => money(r.usdtEquivalent) }, { label: "Benefit", render: r => r.benefit || "—" },
      { label: "Status", render: r => <PaymentBadge status={r.status} /> }, { label: "Note", render: r => r.note || "—" }, { label: "Reviewed", render: r => formatDate(r.reviewedAt) },
      { label: "Admin Note", render: r => r.adminNote || "—" },
    ]} /></Section>

    <Section title="Upgrade Wallet" icon={Wallet}>
      {profile.upgrade?.wallet ? <div className="mb-5 grid gap-4 sm:grid-cols-2"><InfoItem icon={Wallet} label="Current Balance" value={money(profile.upgrade.wallet.balance)} /><InfoItem icon={Calendar} label="Last Updated" value={formatDate(profile.upgrade.wallet.updatedAt)} /></div> : <div className="mb-5"><Empty>No upgrade wallet found.</Empty></div>}
      <h4 className="mb-3 font-semibold text-gray-900 dark:text-white">Upgrade Transactions</h4><DataTable rows={profile.upgrade?.transactions || []} columns={[
        { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Type", render: r => r.type || "—" }, { label: "Amount", render: r => money(r.amount) },
        { label: "Balance Before / After", render: r => `${r.balanceBefore} / ${r.balanceAfter}` }, { label: "Description", render: r => r.description || "—" }, { label: "Milestone ID", render: r => short(r.milestoneRewardId) },
      ]} />
    </Section>

    <Section title="Milestone Rewards" icon={Gift}><DataTable rows={profile.milestones || []} columns={[
      { label: "Date", render: r => formatDate(r.createdAt) }, { label: "Milestone", render: r => r.milestone || "—" }, { label: "Component", render: r => r.component || "—" },
      { label: "Amount", render: r => money(r.amount) }, { label: "Trigger Payment", render: r => short(r.triggerPaymentId) },
    ]} /></Section>

    <Section title="Binary Placement" icon={Network} subtitle="Displays this member's immediate placement relationships only.">
      {binary ? <div className="space-y-5"><div className="grid gap-4 sm:grid-cols-3">
        <InfoItem icon={Network} label="Placement Position" value={binary.position || "Root / Not assigned"} /><InfoItem icon={Network} label="Depth" value={String(binary.depth ?? "—")} /><InfoItem icon={Calendar} label="Placed On" value={formatDate(binary.createdAt)} />
      </div><div className="rounded-xl bg-slate-100 p-4 dark:bg-slate-700"><h4 className="mb-2 font-semibold text-gray-900 dark:text-white">Immediate Parent</h4>
        {binary.parent?.user ? <Link href={`/admin/users/${binary.parent.user.id}`} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">{binary.parent.user.name} ({binary.parent.user.referralCode || binary.parent.user.id})</Link> : <p className="text-sm text-slate-600 dark:text-slate-300">No parent placement.</p>}
      </div><div><h4 className="mb-3 font-semibold text-gray-900 dark:text-white">Immediate Children / Positions</h4><DataTable rows={binary.children || []} columns={[
        { label: "Position", render: r => r.position || "—" }, { label: "Member", render: r => r.user ? <Link href={`/admin/users/${r.user.id}`} className="font-semibold text-blue-600 hover:underline dark:text-blue-400">{r.user.name}</Link> : "—" },
        { label: "Referral Code", render: r => r.user?.referralCode || "—" }, { label: "Account Status", render: r => r.user ? <StatusBadge active={r.user.isActive} /> : "—" }, { label: "Depth", render: r => r.depth ?? "—" },
      ]} /></div></div> : <Empty>This user does not have a binary placement record.</Empty>}
    </Section>

    <p className="text-center text-xs text-slate-600 dark:text-slate-300">Wallet, payment, reward, loan, entitlement and binary records remain read-only. Individual USDT payment permission can be managed separately.</p>
  </div>;
}

