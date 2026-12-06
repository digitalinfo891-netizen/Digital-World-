
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js";

const regionNames = null;

const countries = getCountries()
  .map((country) => ({
    country,
    code: `+${getCountryCallingCode(country)}`,
    name: country,
  }))
  .sort((a, b) => {
    if (a.country === "IN") return -1;
    if (b.country === "IN") return 1;
    return a.name.localeCompare(b.name);
  });

function CountryPicker({
  selectedCountry,
  onSelect,
  inputClass,
}: {
  selectedCountry: CountryCode;
  onSelect: (country: CountryCode) => void;
  inputClass: string;
}) {
  return (
    <select
      id="countryCode"
      name="countryCode"
      value={selectedCountry}
      onChange={(e) => onSelect(e.target.value as CountryCode)}
      className={`${inputClass} block min-h-[52px] w-full`}
      autoComplete="country"
    >
      {countries.map((country) => (
        <option key={country.country} value={country.country}>
          {country.name} ({country.code})
        </option>
      ))}
    </select>
  );
}

export default function AuthForm({
  mode,
}: {
  mode: "login" | "register";
}) {
  const router = useRouter();

  const [registerUsername, setRegisterUsername] = useState("");
  const [usernameStatus, setUsernameStatus] = useState("");
  const [username, setUsername] = useState("");
  const [selectedCountry, setSelectedCountry] =
    useState<CountryCode>("IN");
  const countryCode = `+${getCountryCallingCode(selectedCountry)}`;
  const [phone, setPhone] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [referralCode, setReferralCode] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);

  const register = mode === "register";
  const isIndia = selectedCountry === "IN";

  useEffect(() => {
    if (!register || !registerUsername) { setUsernameStatus(""); return; }
    if (!/^[a-z0-9]{1,9}$/.test(registerUsername)) { setUsernameStatus("Use 1-9 lowercase letters or numbers."); return; }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/auth/username-availability?username=" + encodeURIComponent(registerUsername));
        const data = await response.json();
        if (active) setUsernameStatus(data.message || "Unable to check username.");
      } catch {
        if (active) setUsernameStatus("Unable to check username.");
      }
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [register, registerUsername]);

  useEffect(() => {
    if (!register) return;

    const params = new URLSearchParams(window.location.search);
    const referral = params.get("ref");

    if (referral) {
      setReferralCode(referral.trim().slice(0, 32).toUpperCase());
    }
  }, [register]);

  function getPhoneE164(): string {
    let digits = phone.replace(/\D/g, "");
    const countryDigits = countryCode.replace(/\D/g, "");

    if (digits.startsWith(countryDigits) && digits.length > 10) {
      digits = digits.slice(countryDigits.length);
    }

    digits = digits.replace(/^0+/, "");
    return `${countryCode}${digits}`;
  }

  async function sendRegistrationOtp() {
    setBusy(true); setError("");
    try {
      const phoneE164 = getPhoneE164();
      if (!/^\+[1-9]\d{7,14}$/.test(phoneE164)) { setError("Enter a valid mobile number first."); return; }
      const response = await fetch("/api/auth/otp/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phoneE164, purpose: "REGISTER" }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || "Unable to send OTP."); return; }
      setOtpSent(true); setPhoneVerified(false); setOtp("");
    } catch { setError("Unable to send OTP. Please try again."); }
    finally { setBusy(false); }
  }

  async function verifyRegistrationOtp() {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/auth/otp/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phoneE164: getPhoneE164(), purpose: "REGISTER", otp }) });
      const data = await response.json();
      if (!response.ok) { setError(data.error || "OTP verification failed."); return; }
      setPhoneVerified(true); setOtpSent(false); setOtp("");
    } catch { setError("Unable to verify OTP. Please try again."); }
    finally { setBusy(false); }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");

    if (register && !phoneVerified) { setError("Please verify your mobile number with OTP before registering."); setBusy(false); return; }
    if (register && !termsAccepted) {
      setError("Please accept the Terms & Conditions to create your account.");
      setBusy(false);
      return;
    }

    const normalizedReferralCode = referralCode.trim().toUpperCase();
    const phoneE164 = getPhoneE164();

    if (register && !/^[a-z0-9]{1,9}$/.test(registerUsername)) { setError("Choose a username using 1-9 lowercase letters or numbers."); setBusy(false); return; }
    if (register && usernameStatus !== "Username is available.") { setError("Please wait until your username is confirmed as available."); setBusy(false); return; }

    if (register && !normalizedReferralCode) {
      setError(
        "Referral code is required. Please enter a valid referral code."
      );
      setBusy(false);
      return;
    }

    if (register && isIndia && !/^\+91[6-9]\d{9}$/.test(phoneE164)) {
      setError("Enter a valid 10-digit Indian mobile number.");
      setBusy(false);
      return;
    }

    if (
      register &&
      !isIndia &&
      phoneE164.replace(/\D/g, "").length < 7
    ) {
      setError("Enter a valid mobile number with your country code.");
      setBusy(false);
      return;
    }

    const normalizedPostalCode = postalCode.trim().toUpperCase();

    if (register && isIndia && !/^\d{6}$/.test(normalizedPostalCode)) {
      setError("Enter a valid 6-digit Indian PIN code.");
      setBusy(false);
      return;
    }

    if (
      register &&
      !isIndia &&
      !/^[A-Z0-9][A-Z0-9 -]{0,10}[A-Z0-9]$/.test(normalizedPostalCode)
    ) {
      setError("Enter a valid postal or ZIP code for your country.");
      setBusy(false);
      return;
    }

    if (register && !isIndia && !email.trim()) {
      setError("Email address is required for international accounts.");
      setBusy(false);
      return;
    }

    if (!register && !username.trim()) {
      setError("Enter your mobile number or email address.");
      setBusy(false);
      return;
    }

    try {
      const payload = register
        ? {
            name: registerUsername,
            username: registerUsername,
            countryCode,
            phoneE164,
            postalCode: normalizedPostalCode,
            email: isIndia ? null : email.trim().toLowerCase(),
            password,
            referralCode: normalizedReferralCode,
            termsAccepted,
          }
        : {
            username: username.trim(),
            password,
          };

      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Request failed. Please try again.");
        return;
      }

      router.replace(data.redirectTo || "/dashboard");
      router.refresh();
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-emerald-400 dark:focus:ring-emerald-900";

  return (
    <form onSubmit={submit} className="space-y-5">

      {register && (<div><label htmlFor="registerUsername" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Choose Username</label><input id="registerUsername" name="registerUsername" type="text" autoComplete="username" required minLength={1} maxLength={9} value={registerUsername} onChange={(e) => setRegisterUsername(e.target.value.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 9))} className={inputClass} placeholder="Enter your user name" /><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{usernameStatus || "1-9 lowercase letters or numbers"}</p></div>)}
      {!register && (
        <div>
          <label
            htmlFor="username"
            className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            User Name
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            maxLength={254}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className={inputClass}
            placeholder="Mobile number or email address"
          />
        </div>
      )}

      {register && (
        <>
          <div>
            <label
              htmlFor="countryCode"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Country / Region
            </label>
            <CountryPicker
              selectedCountry={selectedCountry}
              onSelect={(value) => { setSelectedCountry(value); setPhoneVerified(false); setOtpSent(false); setOtp(""); }}
              inputClass={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="phone"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Mobile number
            </label>
            <input
              id="phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              required
              value={phone}
              onChange={(e) => { setPhone(e.target.value); setPhoneVerified(false); setOtpSent(false); setOtp(""); }}
              className={inputClass}
              placeholder={
                isIndia ? "10-digit mobile number" : "Mobile number"
              }
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Country code: {countryCode}
            </p>
$0
            <div className="mt-3 flex flex-wrap items-center gap-3"><button type="button" onClick={sendRegistrationOtp} disabled={busy || phoneVerified} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{phoneVerified ? "Mobile Verified" : otpSent ? "Resend OTP" : "Send OTP"}</button>{phoneVerified && <span className="text-sm font-semibold text-emerald-600">Mobile number verified</span>}</div>{otpSent && <div className="mt-3 flex flex-wrap gap-2"><input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={9} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 9))} placeholder="Enter OTP" className={`${inputClass} min-w-0 flex-1`} /><button type="button" onClick={verifyRegistrationOtp} disabled={busy || otp.length < 4} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Verify OTP</button></div>}
          </div>

          <div>
            <label
              htmlFor="postalCode"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              PIN Code / Post Code
            </label>
            <input
              id="postalCode"
              name="postalCode"
              type="text"
              autoComplete="postal-code"
              required
              maxLength={16}
              value={postalCode}
              onChange={(e) =>
                setPostalCode(e.target.value.toUpperCase())
              }
              className={inputClass}
              placeholder={
                isIndia
                  ? "Enter 6-digit PIN code"
                  : "Enter postal / ZIP code"
              }
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {isIndia
                ? "Enter exactly 6 digits."
                : "Enter your local postal or ZIP code."}
            </p>
          </div>

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Email address {isIndia ? "(optional)" : ""}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required={!isIndia}
              disabled={isIndia}
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`${inputClass} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:text-slate-400`}
              placeholder={
                isIndia
                  ? "Not required for Indian accounts"
                  : "you@example.com"
              }
            />
          </div>
        </>
      )}

      {register && (
        <div>
          <label
            htmlFor="referralCode"
            className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
          >
            Referral code{" "}
            <span className="font-normal text-red-600">(required)</span>
          </label>
          <input
            id="referralCode"
            name="referralCode"
            type="text"
            autoComplete="off"
            required
            maxLength={32}
            value={referralCode}
            onChange={(e) =>
              setReferralCode(e.target.value.toUpperCase())
            }
            placeholder="Enter referral code"
            className={inputClass}
          />
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            A valid referral code is required to create your account.
          </p>
        </div>
      )}

      <div>
        <label
          htmlFor="password"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          Password
        </label>
        <div className="relative"><input id="password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} required minLength={register ? 8 : 1} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputClass} pr-12`} placeholder={register ? "At least 8 characters" : "Enter your password"} /><button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "Hide password" : "Show password"} className="absolute inset-y-0 right-3 flex items-center text-slate-600 dark:text-slate-300">{showPassword ? <EyeOff size={19} /> : <Eye size={19} />}</button></div>
      </div>

      {!register && <div className="flex justify-end text-sm"><Link href="/forgot-password" className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400">Forgot Password?</Link></div>}

      {register && (
        <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100">
          <div className="flex items-start gap-3 text-sm leading-6">
            <input id="termsAccepted" name="termsAccepted" type="checkbox" required checked={termsAccepted} onChange={(e) => setTermsAccepted(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-emerald-700" />
            <div>
              <Link href="/terms" target="_blank" rel="noopener noreferrer" className="mb-1 block font-bold text-emerald-700 underline hover:text-emerald-800 dark:text-emerald-400">Terms &amp; Conditions</Link>
              <p>I am joining this platform of my own free will to learn digital skills, and I accept all rules and will follow all rules.</p>
              <p className="mt-1 font-semibold text-red-600">* Mandatory acceptance</p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <div className="flex items-start gap-3">
            <span className="text-lg leading-none" aria-hidden="true">
              !
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                {error.toLowerCase().includes("already registered")
                  ? "Mobile number already registered"
                  : "Unable to continue"}
              </p>
              <p className="mt-1 leading-6">{error}</p>

              {register &&
                error.toLowerCase().includes("already registered") && (
                  <p className="mt-3">
                    Already have an account?{" "}
                    <Link
                      href="/login"
                      className="font-bold text-emerald-800 underline underline-offset-2"
                    >
                      Sign in here
                    </Link>
                  </p>
                )}
            </div>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={busy || (register && (!termsAccepted || !phoneVerified))}
        className="w-full rounded-xl bg-emerald-700 px-4 py-3.5 font-semibold text-white shadow-sm transition hover:bg-emerald-800 focus:outline-none focus:ring-4 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? "Please wait..." : register ? "Create account" : "Sign in"}
      </button>

      <p className="text-center text-sm text-slate-600 dark:text-slate-300">
        {register ? "Already registered?" : "New to DIGITAL WORD?"}{" "}
        <Link
          className="font-semibold text-emerald-700 hover:underline"
          href={register ? "/login" : "/register"}
        >
          {register ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
