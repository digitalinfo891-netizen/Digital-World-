
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";

const topics = [
  { value: "ACCOUNT_LOGIN", label: "Account / Login Assistance" },
  { value: "CREDIT_ACTIVATION", label: "Credit Activation / Lifetime Access" },
  { value: "WALLET_PAYMENT_REWARDS", label: "Wallet / Payment / Rewards" },
  { value: "COURSE_LEARNING", label: "Course / Learning Support" },
  { value: "SCHOOL_INSTITUTE", label: "School / Institute Support" },
  { value: "OTHER", label: "Others" },
] as const;

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-purple-400 dark:focus:ring-purple-900";

export default function SupportRequestForm() {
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
      setError("Please select a support topic.");
      return;
    }

    if (mobile.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid mobile number.");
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
        setError(data.message || "Unable to submit your request. Please try again.");
        return;
      }

      setSuccess(data.message || "Your support request has been submitted successfully.");
      setFullName("");
      setMobile("");
      setUsername("");
      setTopic("");
      setMessage("");
      setWebsite("");
    } catch {
      setError("Unable to connect to the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <label htmlFor="supportFullName" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Full Name <span className="text-red-600">*</span>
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
          placeholder="Enter your full name"
        />
      </div>

      <div>
        <label htmlFor="supportMobile" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Mobile Number <span className="text-red-600">*</span>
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
          placeholder="Enter your mobile number with country code"
        />
      </div>

      <div>
        <label htmlFor="supportUsername" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          DIGITAL WORD Username <span className="font-normal text-slate-500">(Optional)</span>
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
          placeholder="Enter your username if registered"
        />
      </div>

      <div>
        <label htmlFor="supportTopic" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Support Topic <span className="text-red-600">*</span>
        </label>
        <select
          id="supportTopic"
          name="topic"
          required
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className={inputClass}
        >
          <option value="">Select a support topic</option>
          {topics.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="supportMessage" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
          Describe Your Issue <span className="text-red-600">*</span>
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
          placeholder="Please explain how our support team can help you..."
        />
        <p className="mt-1 text-right text-xs text-slate-500 dark:text-slate-400">
          {message.length}/2000 characters
        </p>
      </div>

      <div
        aria-hidden="true"
        className="absolute -left-[10000px] h-px w-px overflow-hidden"
      >
        <label htmlFor="supportWebsite">Leave this field empty</label>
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
        <div role="alert" aria-live="assertive" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          <p className="font-bold">Unable to submit request</p>
          <p className="mt-1">{error}</p>
        </div>
      )}

      {success && (
        <div role="status" aria-live="polite" className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-200">
          <p className="font-bold">Request submitted successfully</p>
          <p className="mt-1">{success}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full rounded-xl bg-gradient-to-r from-orange-500 to-yellow-500 px-4 py-3.5 font-semibold text-white shadow-sm transition hover:brightness-105 focus:outline-none focus:ring-4 focus:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-60 dark:from-purple-600 dark:to-pink-600 dark:focus:ring-purple-900"
      >
        {busy ? "Submitting..." : "Submit Support Request"}
      </button>

      <p className="text-center text-sm text-slate-600 dark:text-slate-300">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-orange-700 hover:underline dark:text-purple-300">
          Sign in
        </Link>
      </p>
    </form>
  );
}
