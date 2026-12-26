"use client";

import { useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

const countries = getCountries()
  .map((country) => ({
    country,
    code: `+${getCountryCallingCode(country)}`,
  }))
  .sort((a, b) =>
    a.country === "IN" ? -1 : b.country === "IN" ? 1 : a.country.localeCompare(b.country)
  );

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white";

export default function RecoveryForm() {
  const t = useTranslations("Recovery");
  const [country, setCountry] = useState<CountryCode>("IN");
  const [phone, setPhone] = useState("");
  const [username, setUsername] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);

  const code = `+${getCountryCallingCode(country)}`;

  function getPhoneE164() {
    let digits = phone.replace(/\D/g, "");
    const prefix = code.replace(/\D/g, "");

    if (digits.startsWith(prefix) && digits.length > 10) {
      digits = digits.slice(prefix.length);
    }

    return `${code}${digits.replace(/^0+/, "")}`;
  }

  async function sendOtp() {
    setBusy(true);
    setError("");
    setMessage("");
    setResetComplete(false);

    try {
      const phoneE164 = getPhoneE164();

      if (!/^\+[1-9]\d{7,14}$/.test(phoneE164)) {
        setError(t("invalidMobile"));
        return;
      }

      if (!/^[a-z0-9]{1,9}$/.test(username)) {
        setError(t("usernameRequired"));
        return;
      }

      const response = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          phoneE164,
          purpose: "RESET_PASSWORD",
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || t("unableSendOtp"));
        return;
      }

      setSent(true);
      setVerified(false);
      setOtp("");
      setMessage(data.message || t("eligibleOtpSent"));
    } catch {
      setError(t("sendOtpFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    setError("");
    setMessage("");
    setResetComplete(false);

    try {
      const response = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          phoneE164: getPhoneE164(),
          purpose: "RESET_PASSWORD",
          otp,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || t("otpVerificationFailed"));
        return;
      }

      setVerified(true);
      setSent(false);
      setMessage(t("mobileVerified"));
    } catch {
      setError(t("verifyOtpFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setError("");
    setMessage("");
    setResetComplete(false);

    if (password.length < 8 || password.length > 128) {
      setError(t("passwordLength"));
      return;
    }

    if (password !== confirmPassword) {
      setError(t("passwordsMismatch"));
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/auth/recovery/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          phoneE164: getPhoneE164(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || t("resetFailed"));
        return;
      }

      setMessage(data.message || t("resetSuccess"));
      setResetComplete(true);
      setVerified(false);
      setPassword("");
      setConfirmPassword("");
      setOtp("");
    } catch {
      setError(t("resetTryAgain"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          {t("countryRegion")}
        </label>
        <select
          value={country}
          disabled={verified || sent}
          onChange={(e) => {
            setCountry(e.target.value as CountryCode);
            setPhone("");
            setOtp("");
            setSent(false);
            setVerified(false);
            setMessage("");
            setError("");
            setResetComplete(false);
          }}
          className={inputClass}
        >
          {countries.map((item) => (
            <option key={item.country} value={item.country}>
              {item.country} ({item.code})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="recoveryPhone" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          {t("registeredMobile")}
        </label>
        <input
          id="recoveryPhone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={phone}
          disabled={verified || sent}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t("enterRegisteredMobile")}
          className={inputClass}
        />
        <p className="mt-1 text-xs text-slate-500">{t("countryCode")}: {code}</p>
      </div>

      <div>
        <label htmlFor="recoveryUsername" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          {t("accountUsername")}
        </label>
        <input
          id="recoveryUsername"
          type="text"
          autoComplete="username"
          maxLength={9}
          value={username}
          disabled={sent || verified}
          onChange={(e) =>
            setUsername(
              e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 9)
            )
          }
          placeholder={t("enterAccountUsername")}
          className={inputClass}
        />
      </div>

      {!verified && (
        <button
          type="button"
          onClick={sendOtp}
          disabled={busy}
          className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? t("pleaseWait") : sent ? t("resendOtp") : t("sendOtp")}
        </button>
      )}

      {sent && !verified && (
        <div className="space-y-3">
          <input
            aria-label={t("otp")}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={9}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 9))}
            placeholder={t("enterOtp")}
            className={inputClass}
          />
          <button
            type="button"
            onClick={verifyOtp}
            disabled={busy || otp.length < 4}
            className="w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? t("verifying") : t("verifyOtp")}
          </button>
        </div>
      )}

      {verified && (
        <div className="space-y-3">
          <div>
            <label htmlFor="newPassword" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {t("newPassword")}
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t("passwordMin")}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {t("confirmNewPassword")}
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t("reenterPassword")}
              className={inputClass}
            />
          </div>

          <button
            type="button"
            onClick={resetPassword}
            disabled={busy}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? t("resetting") : t("resetPassword")}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {error}
        </p>
      )}

      {message && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
          {message}
        </p>
      )}

      {resetComplete && (
        <Link href="/login" className="block text-center font-semibold text-emerald-700 underline">
          {t("returnToSignIn")}
        </Link>
      )}
    </div>
  );
}
