
"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

const topics = [
  { value: "ACCOUNT_LOGIN", key: "account" },
  { value: "CREDIT_ACTIVATION", key: "credit" },
  { value: "WALLET_PAYMENT_REWARDS", key: "wallet" },
  { value: "COURSE_LEARNING", key: "course" },
  { value: "SCHOOL_INSTITUTE", key: "school" },
  { value: "OTHER", key: "other" },
] as const;

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-purple-400 dark:focus:ring-purple-900";

export default function SupportRequestForm() {
  const t = useTranslations("SupportForm");

  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [username, setUsername] = useState("");
  const [topic, setTopic] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!topic) {
      setError(t("selectTopicError"));
      return;
    }

    if (mobile.replace(/\D/g, "").length < 7) {
      setError(t("mobileError"));
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/support-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          mobile,
          username,
          topic,
          message,
          website,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setError(data.message || t("submitError"));
        return;
      }

      setSuccess(data.message || t("successMessage"));
      setFullName("");
      setMobile("");
      setUsername("");
      setTopic("");
      setMessage("");
      setWebsite("");
    } catch {
      setError(t("connectionError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label
          htmlFor="supportFullName"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {t("fullName")} <span className="text-red-600">*</span>
        </label>
        <input
          id="supportFullName"
          name="fullName"
          type="text"
          autoComplete="name"
          required
          minLength={2}
          maxLength={100}
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className={inputClass}
          placeholder={t("fullNamePlaceholder")}
        />
      </div>

      <div>
        <label
          htmlFor="supportMobile"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {t("mobile")} <span className="text-red-600">*</span>
        </label>
        <input
          id="supportMobile"
          name="mobile"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          maxLength={20}
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          className={inputClass}
          placeholder={t("mobilePlaceholder")}
        />
      </div>

      <div>
        <label
          htmlFor="supportUsername"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {t("username")}{" "}
          <span className="font-normal text-slate-500">
            ({t("optional")})
          </span>
        </label>
        <input
          id="supportUsername"
          name="username"
          type="text"
          autoComplete="username"
          maxLength={50}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className={inputClass}
          placeholder={t("usernamePlaceholder")}
        />
      </div>

      <div>
        <label
          htmlFor="supportTopic"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {t("topic")} <span className="text-red-600">*</span>
        </label>
        <select
          id="supportTopic"
          name="topic"
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className={inputClass}
        >
          <option value="">{t("selectTopic")}</option>
          {topics.map((item) => (
            <option key={item.value} value={item.value}>
              {t(`topics.${item.key}`)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label
          htmlFor="supportMessage"
          className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200"
        >
          {t("issue")} <span className="text-red-600">*</span>
        </label>
        <textarea
          id="supportMessage"
          name="message"
          required
          minLength={10}
          maxLength={2000}
          rows={5}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className={`${inputClass} resize-y`}
          placeholder={t("issuePlaceholder")}
        />
        <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">
          {t("characterCount", { count: message.length })}
        </p>
      </div>

      <div
        aria-hidden="true"
        className="absolute -left-[10000px] h-px w-px overflow-hidden"
      >
        <label htmlFor="supportWebsite">{t("honeypot")}</label>
        <input
          id="supportWebsite"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {error && (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          <p className="font-bold">{t("unableTitle")}</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {success && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
        >
          <p className="font-bold">{t("successTitle")}</p>
          <p className="mt-1">{success}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-yellow-500 px-4 py-3.5 font-semibold text-white shadow-sm transition hover:brightness-105 focus:outline-none focus:ring-4 focus:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-60 dark:from-purple-600 dark:to-pink-600 dark:focus:ring-purple-900"
      >
        {busy ? t("submitting") : t("submit")}
      </button>

      <p className="text-center text-sm text-slate-600 dark:text-slate-300">
        {t("accountQuestion")}{" "}
        <Link
          href="/login"
          className="font-semibold text-orange-700 hover:underline dark:text-purple-300"
        >
          {t("signIn")}
        </Link>
      </p>
    </form>
  );
}
