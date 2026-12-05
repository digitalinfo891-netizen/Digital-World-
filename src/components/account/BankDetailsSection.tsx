
"use client";

import { useCallback, useEffect, useState } from "react";

type BankDetails = {
  accountHolderName: string;
  bankName: string;
  ifscCode: string;
  branchName: string;
  accountType: "SAVINGS" | "CURRENT";
  accountLast4: string;
  hasAccountNumber: boolean;
  updatedAt?: string;
};

type BankRequest = {
  id: string;
  section: "BANK";
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  reviewedAt: string | null;
  adminNote: string | null;
};

const inputClass =
  "mt-2 box-border w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-800 dark:disabled:text-slate-400";

export default function BankDetailsSection() {
  const [bank, setBank] = useState<BankDetails | null>(null);

  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [accountType, setAccountType] =
    useState<"SAVINGS" | "CURRENT">("SAVINGS");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [request, setRequest] = useState<BankRequest | null>(null);

  const loadRequestStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/account/change-requests", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load approval status.");
      }

      const bankRequest = (data.requests ?? []).find(
        (item: BankRequest) => item.section === "BANK"
      );

      setRequest(bankRequest ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load approval status."
      );
    }
  }, []);

  const loadBankDetails = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/account/bank", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || data.message || "Unable to load bank details."
        );
      }

      if (data.bankAccount) {
        const details = data.bankAccount as BankDetails;

        setBank(details);
        setAccountHolderName(details.accountHolderName);
        setBankName(details.bankName);
        setIfscCode(details.ifscCode);
        setBranchName(details.branchName || "");
        setAccountType(details.accountType);
      }

      await loadRequestStatus();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load bank details."
      );
    } finally {
      setLoading(false);
    }
  }, [loadRequestStatus]);

  useEffect(() => {
    void loadBankDetails();
  }, [loadBankDetails]);

  const hasPendingRequest = request?.status === "PENDING";

  function cancelEdit() {
    setAccountHolderName(bank?.accountHolderName ?? "");
    setBankName(bank?.bankName ?? "");
    setIfscCode(bank?.ifscCode ?? "");
    setBranchName(bank?.branchName ?? "");
    setAccountType(bank?.accountType ?? "SAVINGS");
    setAccountNumber("");
    setEditing(false);
    setError("");
  }

  async function saveBankDetails(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (hasPendingRequest) {
      setError(
        "A bank details change is already awaiting admin approval."
      );
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/account/bank", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountHolderName,
          bankName,
          accountNumber,
          ifscCode,
          branchName,
          accountType,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            "Unable to submit bank details."
        );
      }

      setAccountNumber("");
      setEditing(false);

      setMessage(
        data.message ||
          "Bank details submitted for administrator approval."
      );

      await loadRequestStatus();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit bank details."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">
        Loading bank details...
      </p>
    );
  }

  return (
    <section className="w-full min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Bank Account Information
          </h3>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your bank information is securely encrypted.
          </p>
        </div>

        {bank && (
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700 dark:bg-green-900/40 dark:text-green-300">
            Details Saved
          </span>
        )}
      </div>

      {request && (
        <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
              request.status === "PENDING"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200"
                : request.status === "APPROVED"
                  ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200"
                  : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200"
            }`}
          >
            {request.status === "PENDING"
              ? "Awaiting Admin Approval"
              : request.status === "APPROVED"
                ? "Approved"
                : "Rejected"}
          </span>

          {request.adminNote && (
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Admin note: {request.adminNote}
            </p>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {message && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-green-50 p-3 text-sm text-green-700 dark:bg-green-950 dark:text-green-200"
        >
          {message}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {editing
            ? "Edit your information and submit it for approval."
            : "Your saved bank details are read-only."}
        </p>

        {!editing && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setMessage("");
              setEditing(true);
            }}
            disabled={Boolean(hasPendingRequest)}
            className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            Edit Bank Details
          </button>
        )}
      </div>

      {hasPendingRequest && (
        <p className="mt-3 text-sm font-semibold text-amber-700 dark:text-amber-300">
          A bank details change is awaiting administrator approval.
          You cannot submit another bank request until it is reviewed.
        </p>
      )}

      <form
        onSubmit={saveBankDetails}
        className="mt-5 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2"
      >
        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Account Holder Name
          <input
            className={inputClass}
            value={accountHolderName}
            onChange={(e) => setAccountHolderName(e.target.value)}
            disabled={!editing}
            minLength={2}
            maxLength={100}
            required
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Bank Name
          <input
            className={inputClass}
            value={bankName}
            onChange={(e) => setBankName(e.target.value)}
            disabled={!editing}
            minLength={2}
            maxLength={100}
            required
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Account Number
          <input
            className={inputClass}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={accountNumber}
            onChange={(e) =>
              setAccountNumber(e.target.value.replace(/\D/g, ""))
            }
            placeholder={
              bank
                ? `Saved account ending ${bank.accountLast4}`
                : "Enter bank account number"
            }
            minLength={bank ? undefined : 8}
            maxLength={18}
            required={editing && !bank}
            disabled={!editing}
          />

          <span className="mt-1 block text-xs font-normal text-slate-500">
            {bank
              ? "Leave blank to retain your existing account number."
              : "Enter 8–18 digits."}
          </span>
        </label>

        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          IFSC Code
          <input
            className={inputClass}
            value={ifscCode}
            onChange={(e) =>
              setIfscCode(e.target.value.toUpperCase())
            }
            disabled={!editing}
            placeholder="e.g. SBIN0012345"
            pattern="[A-Z]{4}0[A-Z0-9]{6}"
            maxLength={11}
            required
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Branch Name
          <input
            className={inputClass}
            value={branchName}
            onChange={(e) => setBranchName(e.target.value)}
            disabled={!editing}
            maxLength={100}
          />
        </label>

        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Account Type
          <select
            className={inputClass}
            value={accountType}
            disabled={!editing}
            onChange={(e) =>
              setAccountType(
                e.target.value as "SAVINGS" | "CURRENT"
              )
            }
          >
            <option value="SAVINGS">Savings Account</option>
            <option value="CURRENT">Current Account</option>
          </select>
        </label>

        {bank && (
          <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300 md:col-span-2">
            <p>
              Saved account:{" "}
              <strong>•••• {bank.accountLast4}</strong>
            </p>
            <p className="mt-1">
              The complete account number is never displayed.
            </p>
          </div>
        )}

        {editing && (
          <div className="flex flex-wrap gap-3 md:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white disabled:opacity-50"
            >
              {saving ? "Submitting..." : "Submit for Approval"}
            </button>

            <button
              type="button"
              onClick={cancelEdit}
              disabled={saving}
              className="rounded-xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 dark:border-slate-600 dark:text-slate-200"
            >
              Cancel
            </button>
          </div>
        )}
      </form>
    </section>
  );
}
