
"use client";

import { useCallback, useEffect, useState } from "react";
import BankDetailsSection from "./BankDetailsSection";

type Profile = {
  id: string;
  name: string;
  email: string | null;
  countryCode: string | null;
  phoneE164: string | null;
  postalCode: string | null;
  referralCode: string | null;
  role: string;
  createdAt: string;
  emailVerified: string | null;
};

type ReferralMember = {
  id: string;
  name: string;
  createdAt: string;
};

type ChangeRequest = {
  id: string;
  section: "PROFILE" | "WALLET" | "BANK";
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  reviewedAt: string | null;
  adminNote: string | null;
};

type Props = {
  profile: Profile;
  referralCode: string | null;
  referralUrl: string;
  totalReferrals: number;
  referrals: ReferralMember[];
  totalMembers: number;
  leftTotal: number;
  rightTotal: number;
  activeMembers: number;
  nonActiveMembers: number;
  leftActive: number;
  leftNonActive: number;
  rightActive: number;
  rightNonActive: number;
};

const sectionClass =
  "overflow-hidden rounded-2xl border border-orange-400/80 bg-gradient-to-br from-orange-400 via-orange-400 to-amber-300 shadow-lg shadow-orange-900/10 dark:border-fuchsia-400/50 dark:from-[#482064] dark:via-[#762b7d] dark:to-[#c04491]";

const inputClass =
  "mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800 dark:disabled:text-slate-400";

function SectionHeader({
  title,
  description,
  status,
}: {
  title: string;
  description: string;
  status?: ChangeRequest;
}) {
  return (
    <div className="min-w-0">
      <h2 className="text-lg font-bold text-white">
        {title}
      </h2>
      <p className="mt-1 text-sm text-white/90">
        {description}
      </p>

      {status && (
        <div className="mt-2">
          <RequestStatus request={status} />
        </div>
      )}
    </div>
  );
}

function RequestStatus({ request }: { request: ChangeRequest }) {
  const styles = {
    PENDING:
      "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
    APPROVED:
      "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
    REJECTED:
      "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  };

  return (
    <div className="space-y-1">
      <span
        className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${styles[request.status]}`}
      >
        {request.status === "PENDING"
          ? "Awaiting Admin Approval"
          : request.status === "APPROVED"
            ? "Approved"
            : "Rejected"}
      </span>

      {request.adminNote && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Admin note: {request.adminNote}
        </p>
      )}
    </div>
  );
}

export default function AccountDashboard({
  profile: initialProfile,
  referralCode,
  referralUrl,
  totalReferrals,
  referrals,
  totalMembers,
  leftTotal,
  rightTotal,
  activeMembers,
  nonActiveMembers,
  leftActive,
  leftNonActive,
  rightActive,
  rightNonActive,
}: Props) {
  const [name, setName] = useState(initialProfile.name);
  const [postalCode, setPostalCode] = useState(
    initialProfile.postalCode ?? ""
  );

  const [wallet, setWallet] = useState("");
  const [savedWallet, setSavedWallet] = useState("");

  const [editingProfile, setEditingProfile] = useState(false);
  const [editingWallet, setEditingWallet] = useState(false);

  const [profileSaving, setProfileSaving] = useState(false);
  const [walletSaving, setWalletSaving] = useState(false);
  const [walletLoading, setWalletLoading] = useState(true);

  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [requestLoading, setRequestLoading] = useState(true);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  const profileRequest = requests.find(
    (item) => item.section === "PROFILE"
  );

  const walletRequest = requests.find(
    (item) => item.section === "WALLET"
  );

  const bankRequest = requests.find(
    (item) => item.section === "BANK"
  );

  const refreshRequests = useCallback(async () => {
    try {
      const response = await fetch("/api/account/change-requests", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Unable to load change request status."
        );
      }

      setRequests(data.requests ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load request status."
      );
    } finally {
      setRequestLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadWallet() {
      try {
        const response = await fetch(
          "/api/dashboard/rewards/usdt/wallet",
          { cache: "no-store" }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load wallet.");
        }

        if (active) {
          const address = data.wallet?.address ?? "";
          setWallet(address);
          setSavedWallet(address);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load wallet."
          );
        }
      } finally {
        if (active) setWalletLoading(false);
      }
    }

    void loadWallet();
    void refreshRequests();

    return () => {
      active = false;
    };
  }, [refreshRequests]);

  async function copyReferralLink() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${referralUrl}`
      );
      setCopyMessage("Referral link copied.");
    } catch {
      setCopyMessage("Copy failed. Copy the link manually.");
    }
  }

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (profileRequest?.status === "PENDING") {
      setError("A profile change is already awaiting admin approval.");
      return;
    }

    setProfileSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          postalCode: postalCode.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit profile changes.");
      }

      setName(initialProfile.name);
      setPostalCode(initialProfile.postalCode ?? "");
      setEditingProfile(false);
      setMessage(
        "Profile change submitted. Your existing details will remain unchanged until admin approval."
      );

      await refreshRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit profile changes."
      );
    } finally {
      setProfileSaving(false);
    }
  }

  async function saveWallet(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (walletRequest?.status === "PENDING") {
      setError("A wallet change is already awaiting admin approval.");
      return;
    }

    setWalletSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        "/api/dashboard/rewards/usdt/wallet",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: wallet.trim() }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to submit wallet changes.");
      }

      setWallet(savedWallet);
      setEditingWallet(false);
      setMessage(
        "USDT wallet change submitted. Your existing wallet will remain active until admin approval."
      );

      await refreshRequests();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit wallet changes."
      );
    } finally {
      setWalletSaving(false);
    }
  }

  function cancelProfileEdit() {
    setName(initialProfile.name);
    setPostalCode(initialProfile.postalCode ?? "");
    setEditingProfile(false);
  }

  function cancelWalletEdit() {
    setWallet(savedWallet);
    setEditingWallet(false);
  }

  const hasPendingProfile = profileRequest?.status === "PENDING";
  const hasPendingWallet = walletRequest?.status === "PENDING";
  const hasPendingBank = bankRequest?.status === "PENDING";

  return (
    <main className="mx-auto max-w-7xl space-y-4 p-2 sm:p-3">
      <section className="space-y-3 rounded-2xl border border-orange-600 bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 p-3 shadow-lg shadow-orange-900/10 dark:border-fuchsia-500/30 dark:from-[#28113f] dark:via-[#612477] dark:to-[#913878] sm:p-5">
        <div>
          <h1 className="text-2xl font-extrabold text-white">My Account Overview</h1>
          <p className="mt-1 text-sm text-white/90 dark:text-slate-400">Your network and membership statistics.</p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-3 shadow-md dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]"><p className="text-xs text-white/90">Total Network</p><p className="mt-1 text-2xl font-bold text-white">{totalMembers}</p></div>
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 shadow-md dark:border-fuchsia-500/40 dark:from-[#512064] dark:via-[#873078] dark:to-[#b04487] p-4 shadow-sm dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]"><p className="text-xs text-white/90">Active Members</p><p className="mt-1 text-2xl font-bold text-white">{activeMembers}</p></div>
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-3 shadow-md dark:border-pink-500/40 dark:from-[#512064] dark:via-[#873078] dark:to-[#b04487]"><p className="text-xs text-white/90">Non-Active Members</p><p className="mt-1 text-2xl font-bold text-white">{nonActiveMembers}</p></div>
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-3 shadow-md dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]"><p className="text-xs text-white/90">Direct Referrals</p><p className="mt-1 text-2xl font-bold text-white">{totalReferrals}</p></div>
        </div>
        <div className="grid gap-2 md:grid-cols-2">
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-3 shadow-md dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]"><div className="mb-3 flex justify-between"><h2 className="font-bold text-white">Left Team</h2><span className="text-xl font-extrabold text-white">{leftTotal}</span></div><div className="grid grid-cols-2 gap-3"><div className="rounded-lg border border-orange-300 bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 shadow-sm dark:border-fuchsia-500/40 dark:from-[#512064] dark:via-[#873078] dark:to-[#b04487] p-3 dark:border-fuchsia-500/30 dark:from-[#512064] dark:to-[#87377f]"><p className="text-xs text-white/90">Active</p><p className="text-xl font-bold text-white">{leftActive}</p></div><div className="rounded-lg border border-orange-300 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 shadow-sm dark:border-pink-500/40 dark:from-[#68266f] dark:via-[#96377f] dark:to-[#b04487] p-3 dark:border-pink-500/30 dark:from-[#a33c7e] dark:to-[#a33c7e]"><p className="text-xs text-white/90">Non-Active</p><p className="text-xl font-bold text-white">{leftNonActive}</p></div></div></div>
          <div className="rounded-xl border border-orange-400/80 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 p-3 shadow-md dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]"><div className="mb-3 flex justify-between"><h2 className="font-bold text-white">Right Team</h2><span className="text-xl font-extrabold text-white">{rightTotal}</span></div><div className="grid grid-cols-2 gap-3"><div className="rounded-lg border border-orange-300 bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 shadow-sm dark:border-fuchsia-500/40 dark:from-[#512064] dark:via-[#873078] dark:to-[#b04487] p-3 dark:border-fuchsia-500/30 dark:from-[#512064] dark:to-[#87377f]"><p className="text-xs text-white/90">Active</p><p className="text-xl font-bold text-white">{rightActive}</p></div><div className="rounded-lg border border-orange-300 bg-gradient-to-br from-orange-700 via-orange-600 to-amber-600 shadow-sm dark:border-pink-500/40 dark:from-[#68266f] dark:via-[#96377f] dark:to-[#b04487] p-3 dark:border-pink-500/30 dark:from-[#a33c7e] dark:to-[#a33c7e]"><p className="text-xs text-white/90">Non-Active</p><p className="text-xl font-bold text-white">{rightNonActive}</p></div></div></div>
        </div>
      </section>

      {(message || error) && (
        <div
          role={error ? "alert" : "status"}
          className={`rounded-xl border p-4 text-sm ${
            error
              ? "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
              : "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-950 dark:text-green-200"
          }`}
        >
          {error || message}
        </div>
      )}

      <div className="space-y-3 rounded-2xl border border-orange-600 bg-gradient-to-br from-orange-600 via-orange-500 to-amber-500 p-3 shadow-lg shadow-orange-900/10 dark:border-fuchsia-500/30 dark:from-[#28113f] dark:via-[#612477] dark:to-[#913878] sm:p-5">
        {/* PERSONAL PROFILE */}

        <details className={sectionClass}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
            <SectionHeader
              title="1. Personal Profile"
              description="View and request changes to your personal information."
              status={profileRequest}
            />
            <span className="text-sm font-semibold text-white">
              Expand +
            </span>
          </summary>

          <div className="border-t border-slate-200 p-5 dark:border-slate-700 sm:p-6">
            <div className="mb-5 flex flex-wrap justify-between gap-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Your saved information is read-only until you select Edit.
              </p>

              {!editingProfile && (
                <button
                  type="button"
                  disabled={Boolean(hasPendingProfile) || requestLoading}
                  onClick={() => {
                    setMessage("");
                    setError("");
                    setEditingProfile(true);
                  }}
                  className="rounded-xl bg-orange-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-900 dark:bg-purple-700 dark:hover:bg-purple-600 disabled:opacity-50"
                >
                  Edit Profile
                </button>
              )}
            </div>

            <form
              onSubmit={saveProfile}
              className="grid gap-4 sm:grid-cols-2"
            >
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Full Name
                <input
                  className={inputClass}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={!editingProfile}
                  required
                  minLength={2}
                  maxLength={80}
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Email
                <input
                  className={inputClass}
                  value={initialProfile.email ?? ""}
                  readOnly
                  disabled
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Phone
                <input
                  className={inputClass}
                  value={`${initialProfile.countryCode ?? ""} ${initialProfile.phoneE164 ?? ""}`.trim()}
                  readOnly
                  disabled
                />
              </label>

              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Postal Code
                <input
                  className={inputClass}
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  disabled={!editingProfile}
                  required
                  minLength={2}
                  maxLength={16}
                />
              </label>

              {editingProfile && (
                <div className="flex flex-wrap gap-3 sm:col-span-2">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="rounded-xl bg-orange-800 px-6 py-3 font-bold text-white hover:bg-orange-900 dark:bg-purple-700 dark:hover:bg-purple-600 disabled:opacity-50"
                  >
                    {profileSaving ? "Submitting..." : "Submit for Approval"}
                  </button>

                  <button
                    type="button"
                    onClick={cancelProfileEdit}
                    disabled={profileSaving}
                    className="rounded-xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {hasPendingProfile && (
                <p className="text-sm font-semibold text-amber-700 dark:text-amber-300 sm:col-span-2">
                  Your profile change is awaiting administrator approval.
                </p>
              )}
            </form>
          </div>
        </details>

        {/* USDT WALLET */}

        <details className={sectionClass}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
            <SectionHeader
              title="2. USDT Wallet"
              description="View and request changes to your BEP20 wallet address."
              status={walletRequest}
            />
            <span className="text-sm font-semibold text-white">
              Expand +
            </span>
          </summary>

          <div className="border-t border-slate-200 p-5 dark:border-slate-700 sm:p-6">
            <div className="mb-5 flex flex-wrap justify-between gap-3">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Wallet changes require administrator approval.
              </p>

              {!editingWallet && (
                <button
                  type="button"
                  disabled={
                    walletLoading ||
                    Boolean(hasPendingWallet) ||
                    requestLoading
                  }
                  onClick={() => {
                    setMessage("");
                    setError("");
                    setEditingWallet(true);
                  }}
                  className="rounded-xl bg-orange-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-900 dark:bg-purple-700 dark:hover:bg-purple-600 disabled:opacity-50"
                >
                  Edit Wallet
                </button>
              )}
            </div>

            {walletLoading ? (
              <p className="text-sm text-slate-500">Loading wallet...</p>
            ) : (
              <form onSubmit={saveWallet}>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
                  BEP20 Wallet Address
                  <input
                    className={inputClass}
                    value={wallet}
                    onChange={(e) => setWallet(e.target.value)}
                    disabled={!editingWallet}
                    placeholder="0x..."
                    pattern="^0x[a-fA-F0-9]{40}$"
                    title="Enter a valid 42-character BEP20 address"
                    required
                  />
                </label>

                {editingWallet && (
                  <>
                    <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                      Verify the address and network carefully.
                      Changes will take effect only after administrator approval.
                    </p>

                    <div className="mt-5 flex flex-wrap gap-3">
                      <button
                        type="submit"
                        disabled={walletSaving}
                        className="rounded-xl bg-orange-800 px-6 py-3 font-bold text-white hover:bg-orange-900 dark:bg-purple-700 dark:hover:bg-purple-600 disabled:opacity-50"
                      >
                        {walletSaving ? "Submitting..." : "Submit for Approval"}
                      </button>

                      <button
                        type="button"
                        onClick={cancelWalletEdit}
                        disabled={walletSaving}
                        className="rounded-xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                )}

                {hasPendingWallet && (
                  <p className="mt-4 text-sm font-semibold text-amber-700 dark:text-amber-300">
                    Your wallet change is awaiting administrator approval.
                  </p>
                )}
              </form>
            )}
          </div>
        </details>

        {/* BANK DETAILS */}

        <details className={sectionClass}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
            <SectionHeader
              title="3. Bank Details"
              description="View and request changes to your encrypted bank information."
              status={bankRequest}
            />
            <span className="text-sm font-semibold text-white">
              Expand +
            </span>
          </summary>

          <div className="border-t border-slate-200 p-5 dark:border-slate-700 sm:p-6">
            <BankDetailsSection />
            {hasPendingBank && (
              <p className="mt-4 text-sm font-semibold text-amber-700 dark:text-amber-300">
                Your bank detail change is awaiting administrator approval.
              </p>
            )}
          </div>
        </details>

        {/* REFERRAL AND NETWORK */}

        <details className={sectionClass}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 p-3 sm:p-4 [&::-webkit-details-marker]:hidden">
            <SectionHeader
              title="4. Referral & Network"
              description="View your referral code, referrals and network statistics."
            />
            <span className="text-sm font-semibold text-white">
              Expand +
            </span>
          </summary>

          <div className="border-t border-slate-200 p-5 dark:border-slate-700 sm:p-6">
            <p className="mb-4 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
              View only
            </p>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-orange-200 bg-gradient-to-br from-orange-200 via-amber-200 to-yellow-300 p-5 shadow-sm dark:border-fuchsia-500/30 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Direct Referrals
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {totalReferrals}
                </p>
              </div>

              <div className="rounded-xl border border-violet-200 bg-gradient-to-br from-violet-200 via-fuchsia-100 to-amber-50 p-5 shadow-sm dark:border-fuchsia-500/30 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Total Network Members
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {totalMembers}
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-200 via-teal-50 to-amber-50 p-5 shadow-sm dark:border-fuchsia-500/30 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Left Members
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {leftTotal}
                </p>
              </div>

              <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-200 via-yellow-200 to-orange-300 p-5 shadow-sm dark:border-pink-500/30 dark:from-[#512064] dark:via-[#873078] dark:to-[#b04487]">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Right Members
                </p>
                <p className="mt-2 text-3xl font-extrabold text-slate-900 dark:text-white">
                  {rightTotal}
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-amber-300/60 bg-gradient-to-br from-orange-200 via-amber-200 to-yellow-300 p-5 shadow-md dark:border-fuchsia-500/40 dark:from-[#42175f] dark:via-[#762b7d] dark:to-[#9d438f]">
              <h3 className="font-bold text-slate-900 dark:text-white">
                Your Referral Code
              </h3>

              <p className="mt-2 break-all text-lg font-extrabold text-slate-900 dark:text-white">
                {referralCode ?? "Not available"}
              </p>

              <label className="mt-4 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Referral Link
                <input
                  readOnly
                  value={referralUrl}
                  className={inputClass}
                />
              </label>

              <button
                type="button"
                onClick={() => void copyReferralLink()}
                disabled={!referralCode}
                className="mt-3 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                Copy Referral Link
              </button>

              {copyMessage && (
                <p className="mt-2 text-sm text-green-600 dark:text-green-400">
                  {copyMessage}
                </p>
              )}
            </div>

            <div className="mt-6">
              <h3 className="font-bold text-slate-900 dark:text-white">
                Recent Direct Referrals
              </h3>

              {referrals.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                  No direct referrals yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="text-slate-600 dark:text-slate-300">
                        <th className="p-3">Member</th>
                        <th className="p-3">Joined</th>
                      </tr>
                    </thead>

                    <tbody>
                      {referrals.map((member) => (
                        <tr
                          key={member.id}
                          className="border-t border-slate-200 dark:border-slate-700"
                        >
                          <td className="p-3 text-slate-900 dark:text-white">
                            {member.name}
                          </td>
                          <td className="p-3 text-slate-600 dark:text-slate-300">
                            {member.createdAt.slice(0, 10).split("-").reverse().join("/")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </details>
      </div>
    </main>
  );
}
