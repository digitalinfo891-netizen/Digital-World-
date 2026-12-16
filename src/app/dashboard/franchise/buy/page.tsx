
"use client";

import { useEffect, useMemo, useState } from "react";

type CreatedAccount = {
  username: string;
};

type EligibilityResponse = { eligible?: boolean; error?: string; checks?: { activeAccount: boolean; binaryPlacement: boolean; noBinaryDescendants: boolean; directReferralCapacity: boolean }; };

type BookingResponse = {
  ok?: boolean;
  error?: string;
  message?: string;
  level?: number;
  accountCount?: number;
  accounts?: CreatedAccount[];
};

const LEVELS = [1, 2, 3, 4, 5, 6];

export default function BookAClassPage() {
  const [level, setLevel] = useState("1");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [declarationAccepted, setDeclarationAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<BookingResponse | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityResponse | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(true);
  const [eligibilityError, setEligibilityError] = useState("");
  useEffect(() => {
    let cancelled = false;
    fetch("/api/dashboard/franchise/buy/eligibility", { cache: "no-store" })
      .then(async (response) => {
        const result = (await response.json()) as EligibilityResponse;
        if (!response.ok) throw new Error(result.error || "Unable to check eligibility.");
        if (!cancelled) setEligibility(result);
      })
      .catch((error: unknown) => { if (!cancelled) setEligibilityError(error instanceof Error ? error.message : "Unable to check eligibility."); })
      .finally(() => { if (!cancelled) setEligibilityLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const selectedLevel = Number(level);

  const accountCount = useMemo(
    () => 2 ** (selectedLevel + 1) - 2,
    [selectedLevel],
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess(null);

    if (password.length < 8 || password.length > 128) {
      setError("Temporary password must contain between 8 and 128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (!declarationAccepted) {
      setError("Please accept the declaration before proceeding.");
      return;
    }

    const confirmed = window.confirm(
      `You are about to create ${accountCount} student accounts for Level ${selectedLevel}. This action cannot be undone. Do you want to continue?`,
    );

    if (!confirmed) return;

    setLoading(true);

    try {
      const response = await fetch("/api/dashboard/franchise/buy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          level: selectedLevel,
          password,
          confirmPassword,
          declarationAccepted: true,
        }),
      });

      const result = (await response.json()) as BookingResponse;

      if (!response.ok || !result.ok) {
        setError(result.error || "Unable to create class accounts.");
        return;
      }

      setSuccess(result);
      setPassword("");
      setConfirmPassword("");
      setDeclarationAccepted(false);
    } catch {
      setError("A network error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 p-4 sm:p-6">
      <div>
        <p className="text-sm font-medium text-blue-600">
          Franchise Management
        </p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900 dark:text-slate-100 sm:text-3xl">
          Book a Class
        </h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          Create student accounts and automatically arrange them in your
          binary network.
        </p>
      </div>

      {!success && (
        <section className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-100">Booking Eligibility</h2>
          {eligibilityLoading ? <p className="mt-3 text-sm text-gray-600 dark:text-slate-300">Checking your eligibility...</p> : eligibilityError ? <p role="alert" className="mt-3 text-sm text-red-600 dark:text-red-300">{eligibilityError}</p> : eligibility?.checks ? <div className="mt-3 space-y-2">
            {([["activeAccount","Active account"],["binaryPlacement","Binary placement available"],["noBinaryDescendants","No existing binary descendants"],["directReferralCapacity","Capacity for two direct referrals"]] as const).map(([key,label]) => <div key={key} className="flex items-center gap-2 text-sm"><span className={eligibility.checks?.[key] ? "text-green-600" : "text-red-600"}>{eligibility.checks?.[key] ? "✓" : "✕"}</span><span className="text-gray-700 dark:text-slate-200">{label}</span></div>)}
            <p className={`mt-3 text-sm font-semibold ${eligibility.eligible ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300"}`}>{eligibility.eligible ? "Eligible to Book" : "Not Eligible to Book"}</p>
          </div> : null}
        </section>
      )}
      {success ? (
        <div className="space-y-5 rounded-xl border border-green-200 dark:border-green-800 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6">
          <div className="rounded-lg bg-green-50 dark:bg-green-950/40 p-4">
            <h2 className="text-lg font-semibold text-green-800 dark:text-green-200">
              Class accounts created successfully
            </h2>
            <p className="mt-1 text-sm text-green-700 dark:text-green-300">
              {success.message}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-gray-50 dark:bg-slate-800 p-4">
              <p className="text-xs text-gray-500 dark:text-slate-400">Selected level</p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-slate-100">
                {success.level}
              </p>
            </div>

            <div className="rounded-lg bg-gray-50 dark:bg-slate-800 p-4">
              <p className="text-xs text-gray-500 dark:text-slate-400">Accounts created</p>
              <p className="mt-1 text-2xl font-bold text-gray-900 dark:text-slate-100">
                {success.accountCount}
              </p>
            </div>
          </div>

          <div>
            <h3 className="font-semibold text-gray-900 dark:text-slate-100">
              Generated student usernames
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
              Save this list and share each username with its respective
              student. The temporary password is not displayed here.
            </p>

            <div className="mt-3 max-h-96 overflow-y-auto rounded-lg border border-gray-200 dark:border-slate-700">
              <div className="grid grid-cols-1 gap-0 sm:grid-cols-2">
                {success.accounts?.map((account, index) => (
                  <div
                    key={`${account.username}-${index}`}
                    className="flex items-center justify-between border-b border-gray-100 dark:border-slate-700 px-4 py-3 text-sm"
                  >
                    <span className="text-gray-500 dark:text-slate-400">
                      Student {index + 1}
                    </span>
                    <span className="font-mono font-semibold text-gray-900 dark:text-slate-100">
                      {account.username}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const usernames =
                  success.accounts?.map((account) => account.username).join("\n") || "";
                void navigator.clipboard.writeText(usernames);
              }}
              className="mt-4 rounded-lg border border-gray-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-800 dark:bg-slate-800"
            >
              Copy all usernames
            </button>
          </div>

          <div className="rounded-lg bg-blue-50 dark:bg-blue-950/40 p-4 text-sm text-blue-800 dark:text-blue-200">
            Each student must log in using the temporary password and complete
            first-login setup by choosing a new password and personally
            accepting the Terms & Conditions.
          </div>

          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            Book another class
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="space-y-6 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6"
        >
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
              Select class level
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
              Select the binary level you want to create under your account.
              Your account is treated as Level 0.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {LEVELS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setLevel(String(item))}
                  className={`rounded-lg border p-3 text-center transition ${
                    selectedLevel === item
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 ring-1 ring-blue-600"
                      : "border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-200 hover:border-blue-300 dark:hover:border-blue-600"
                  }`}
                >
                  <span className="block text-xs text-gray-500 dark:text-slate-400">Level</span>
                  <span className="mt-1 block text-xl font-bold">
                    {item}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-blue-100 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 p-4">
            <p className="text-sm font-medium text-blue-900 dark:text-blue-200">
              Account creation summary
            </p>

            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm text-blue-800 dark:text-blue-200">
                Selected level
              </span>
              <span className="font-semibold text-blue-900 dark:text-blue-200">
                Level {selectedLevel}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between">
              <span className="text-sm text-blue-800 dark:text-blue-200">
                Total student accounts
              </span>
              <span className="text-2xl font-bold text-blue-900 dark:text-blue-200">
                {accountCount}
              </span>
            </div>

            <p className="mt-3 text-xs text-blue-700 dark:text-blue-300">
              All positions from Level 1 through Level {selectedLevel} will
              be created automatically with LEFT and RIGHT placements.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-slate-100">
              Temporary login password
            </h2>
            <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
              The same temporary password will be assigned to all newly
              created student accounts. Each student must change it on
              their first login.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="temporary-password"
                  className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200"
                >
                  Temporary password
                </label>
                <input
                  id="temporary-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Enter temporary password"
                  className="w-full rounded-lg border border-gray-300 dark:border-slate-600 px-3 py-2.5 text-sm text-gray-900 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-password"
                  className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-slate-200"
                >
                  Confirm temporary password
                </label>
                <input
                  id="confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder="Confirm temporary password"
                  className="w-full rounded-lg border border-gray-300 dark:border-slate-600 px-3 py-2.5 text-sm text-gray-900 dark:text-slate-100 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            <p className="mt-2 text-xs text-gray-500 dark:text-slate-400">
              Minimum 8 characters. Passwords are stored securely as
              encrypted hashes, not as readable text.
            </p>
          </div>

          <div className="rounded-lg border border-gray-200 dark:border-slate-700 p-4">
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={declarationAccepted}
                onChange={(event) =>
                  setDeclarationAccepted(event.target.checked)
                }
                className="mt-1 h-4 w-4 rounded border-gray-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm leading-6 text-gray-700 dark:text-slate-200">
                I confirm that I am authorized to book this class and create
                the student accounts. I understand that I am responsible
                for sharing the login details securely with the respective
                students. Each student must personally accept the Terms &
                Conditions and change the temporary password during their
                first login.
              </span>
            </label>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 p-3 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !declarationAccepted || eligibilityLoading || eligibility?.eligible !== true}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {loading
              ? "Creating student accounts..."
              : `Create ${accountCount} Student Accounts`}
          </button>

          <p className="text-xs text-gray-500 dark:text-slate-400">
            Booking is subject to your membership eligibility, binary
            placement availability, and referral limits. Account creation
            is performed together in one transaction.
          </p>
        </form>
      )}
    </div>
  );
}
