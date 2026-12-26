"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

export default function FirstLoginSetupPage() {
  const t = useTranslations("FirstLoginSetup");
  const router = useRouter();

  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;

        if (!data.authenticated) {
          router.replace("/login");
          return;
        }

        if (!data.mustChangePassword) {
          router.replace("/dashboard");
          return;
        }

        setChecking(false);
      })
      .catch(() => {
        if (active) {
          setError(t("sessionError"));
          setChecking(false);
        }
      });

    return () => {
      active = false;
    };
  }, [router, t]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (password.length < 8 || password.length > 128) {
      setError(t("passwordLength"));
      return;
    }

    if (password !== confirmPassword) {
      setError(t("passwordMismatch"));
      return;
    }

    if (!termsAccepted) {
      setError(t("termsRequired"));
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/auth/first-login-setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword, termsAccepted }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || t("setupFailed"));
        return;
      }

      router.replace(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError(t("connectionError"));
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-slate-600">{t("checkingSession")}</p>
      </main>
    );
  }

  const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100";

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
        <Link href="/" className="font-semibold text-emerald-700">
          {"<-"} DIGITAL WORLD
        </Link>

        <h1 className="mt-7 text-3xl font-bold text-slate-900">
          {t("title")}
        </h1>

        <p className="mb-8 mt-2 text-slate-600">
          {t("description")}
        </p>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">
              {t("newPassword")}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
              placeholder={t("enterPassword")}
            />
            <p className="mt-1 text-xs text-slate-500">
              {t("passwordHint")}
            </p>
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-semibold text-slate-700">
              {t("confirmPassword")}
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={inputClass}
              placeholder={t("reenterPassword")}
            />
          </div>

          <label className="flex items-start gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-1 h-4 w-4 accent-emerald-600"
            />
            <span>
              {t("termsAgreement")}{" "}
              <Link
                href="/terms"
                target="_blank"
                className="font-semibold text-emerald-700 underline"
              >
                {t("termsConditions")}
              </Link>{" "}
              {t("termsEffectiveDate")}
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? t("completing") : t("saveContinue")}
          </button>
        </form>
      </section>
    </main>
  );
}