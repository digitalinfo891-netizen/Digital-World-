"use client";

import { useState } from "react";

type ReferralLinkActionsProps = {
  referralUrl: string;
};

export default function ReferralLinkActions({
  referralUrl,
}: ReferralLinkActionsProps) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function copyReferralLink() {
    setCopied(false);
    setError("");

    try {
      const absoluteUrl = new URL(
        referralUrl,
        window.location.origin
      ).toString();

      await navigator.clipboard.writeText(absoluteUrl);
      setCopied(true);
    } catch {
      setError("Unable to copy automatically. Please copy the link manually.");
    }
  }

  return (
    <div className="mt-3">
      <button
        type="button"
        onClick={copyReferralLink}
        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-emerald-300 bg-gradient-to-r from-emerald-50 to-green-100 px-5 py-3 text-sm font-bold text-emerald-900 shadow-sm transition hover:from-emerald-100 hover:to-green-200 dark:border-emerald-400/40 dark:from-emerald-950 dark:to-green-900 dark:text-emerald-100 dark:hover:from-emerald-900 dark:hover:to-green-800"
      >
        {copied ? "Referral link copied!" : "Copy referral link"}
      </button>

      {error && (
        <p role="alert" className="mt-2 text-sm text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {copied && (
        <p role="status" className="mt-2 text-sm text-emerald-700 dark:text-emerald-300">
          Share this link with the learner you invite.
        </p>
      )}
    </div>
  );
}
