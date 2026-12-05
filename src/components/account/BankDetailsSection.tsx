
"use client";

import { useEffect, useState } from "react";

type BankDetails = {
  accountHolderName: string;
  bankName: string;
  ifscCode: string;
  branchName: string;
  accountType: "SAVINGS" | "CURRENT";
  accountLast4: string;
  hasAccountNumber: boolean;
};

const inputClass = "mt-2 box-border w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:border-blue-500 dark:border-slate-600 dark:bg-slate-900 dark:text-white";

export default function BankDetailsSection() {
  const [bank, setBank] = useState<BankDetails | null>(null);
  const [accountHolderName, setAccountHolderName] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifscCode, setIfscCode] = useState("");
  const [branchName, setBranchName] = useState("");
  const [accountType, setAccountType] = useState<"SAVINGS" | "CURRENT">("SAVINGS");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadBankDetails() {
      try {
        const response = await fetch("/api/account/bank", {
          cache: "no-store",
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Unable to load bank details.");
        }

        if (!active) return;

        if (data.bankAccount) {
          const details = data.bankAccount as BankDetails;
          setBank(details);
          setAccountHolderName(details.accountHolderName);
          setBankName(details.bankName);
          setIfscCode(details.ifscCode);
          setBranchName(details.branchName || "");
          setAccountType(details.accountType);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load bank details.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadBankDetails();

    return () => {
      active = false;
    };
  }, []);

  async function saveBankDetails(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
          data.message || "Unable to save bank details."
        );
      }

      setBank(data.bankAccount);
      setAccountNumber("");
      setMessage(data.message || "Bank details saved successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save bank details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Bank Account Details
          </h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Add or update your bank account information securely.
          </p>
        </div>

        {bank && (
          <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700 dark:bg-green-900/40 dark:text-green-300">
            Details Saved
          </span>
        )}
      </div>

      {loading ? (
        <p className="mt-5 text-sm text-slate-500">Loading bank details...</p>
      ) : (
        <form onSubmit={saveBankDetails} className="mt-5 grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Account Holder Name
            <input
              className={inputClass}
              value={accountHolderName}
              onChange={(e) => setAccountHolderName(e.target.value)}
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
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
              placeholder={
                bank
                  ? `Saved account ending ${bank.accountLast4} — leave blank to keep`
                  : "Enter bank account number"
              }
              minLength={bank ? undefined : 8}
              maxLength={18}
              required={!bank}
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
              onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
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
              maxLength={100}
            />
          </label>

          <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            Account Type
            <select
              className={inputClass}
              value={accountType}
              onChange={(e) =>
                setAccountType(e.target.value as "SAVINGS" | "CURRENT")
              }
            >
              <option value="SAVINGS">Savings Account</option>
              <option value="CURRENT">Current Account</option>
            </select>
          </label>

          {bank && (
            <div className="sm:col-span-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-700 dark:bg-slate-900 dark:text-slate-300">
              <p>
                Saved account: <strong>•••• {bank.accountLast4}</strong>
              </p>
              <p className="mt-1">
                The complete account number is never displayed.
              </p>
            </div>
          )}

          {error && (
            <p className="sm:col-span-2 text-sm text-red-600">{error}</p>
          )}

          {message && (
            <p className="sm:col-span-2 text-sm text-green-600">{message}</p>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : bank
                  ? "Update Bank Details"
                  : "Save Bank Details"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
