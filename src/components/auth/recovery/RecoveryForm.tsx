
"use client";

import { useState } from "react";
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js";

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

    try {
      const phoneE164 = getPhoneE164();

      if (!/^\+[1-9]\d{7,14}$/.test(phoneE164)) {
        setError("Enter a valid mobile number.");
        return;
      }

      if (!/^[a-z0-9]{1,9}$/.test(username)) {
        setError("Enter your account username.");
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
        setError(data.error || "Unable to send OTP.");
        return;
      }

      setSent(true);
      setVerified(false);
      setOtp("");
      setMessage(data.message || "If the account is eligible, an OTP has been sent.");
    } catch {
      setError("Unable to send OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyOtp() {
    setBusy(true);
    setError("");
    setMessage("");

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
        setError(data.error || "OTP verification failed.");
        return;
      }

      setVerified(true);
      setSent(false);
      setMessage("Mobile number verified. Set your new password below.");
    } catch {
      setError("Unable to verify OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    setError("");
    setMessage("");

    if (password.length < 8 || password.length > 128) {
      setError("Password must be between 8 and 128 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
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
        setError(data.error || "Password reset failed.");
        return;
      }

      setMessage(data.message || "Password reset successfully.");
      setVerified(false);
      setPassword("");
      setConfirmPassword("");
      setOtp("");
    } catch {
      setError("Unable to reset password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Country / Region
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
          Registered mobile number
        </label>
        <input
          id="recoveryPhone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={phone}
          disabled={verified || sent}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Enter registered mobile number"
          className={inputClass}
        />
        <p className="mt-1 text-xs text-slate-500">Country code: {code}</p>
      </div>

      <div>
        <label htmlFor="recoveryUsername" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Account username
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
          placeholder="Enter account username"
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
          {busy ? "Please wait..." : sent ? "Resend OTP" : "Send OTP"}
        </button>
      )}

      {sent && !verified && (
        <div className="space-y-3">
          <input
            aria-label="OTP"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={9}
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 9))}
            placeholder="Enter OTP"
            className={inputClass}
          />
          <button
            type="button"
            onClick={verifyOtp}
            disabled={busy || otp.length < 4}
            className="w-full rounded-xl bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Verifying..." : "Verify OTP"}
          </button>
        </div>
      )}

      {verified && (
        <div className="space-y-3">
          <div>
            <label htmlFor="newPassword" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              New password
            </label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
              Confirm new password
            </label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className={inputClass}
            />
          </div>

          <button
            type="button"
            onClick={resetPassword}
            disabled={busy}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
          >
            {busy ? "Resetting..." : "Reset Password"}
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

      {message.includes("Password reset successfully") && (
        <a href="/login" className="block text-center font-semibold text-emerald-700 underline">
          Return to Sign in
        </a>
      )}
    </div>
  );
}
