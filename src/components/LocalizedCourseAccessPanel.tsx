
"use client";

import Image from "next/image";
import NextLink from "next/link";
import { Link } from "@/i18n/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  Award,
  CheckCircle2,
  CreditCard,
  LockKeyhole,
} from "lucide-react";

type Props = {
  courseId: string;
  accessType: "FREE" | "MEMBERSHIP" | "PAID";
  price: string | null;
  certificateEnabled: boolean;
};

type Payment = {
  id: string;
  amount: string;
  currency: string;
  status: string;
  method: string;
  courseId?: string;
  courseTitle?: string;
};

function formatPrice(price: string | null, locale: string, unavailable: string) {
  if (
    !price ||
    !Number.isFinite(Number(price)) ||
    Number(price) <= 0
  ) {
    return unavailable;
  }

  const localeCode =
    locale === "gu" ? "gu-IN" : locale === "hi" ? "hi-IN" : "en-IN";

  return new Intl.NumberFormat(localeCode, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(price));
}

export default function LocalizedCourseAccessPanel({
  courseId,
  accessType,
  price,
  certificateEnabled,
}: Props) {
  const t = useTranslations("CourseAccess");
  const locale = useLocale();

  const [payment, setPayment] = useState<Payment | null>(null);
  const [transactionRef, setTransactionRef] = useState("");
  const [payerReference, setPayerReference] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const formattedPrice = (value: string | null) =>
    formatPrice(value, locale, t("priceUnavailable"));

  async function createPayment() {
    try {
      setLoading(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/payments/course/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ courseId }),
      });

      const data = await response.json();

      if (!response.ok || !data.payment) {
        throw new Error(data.error || t("unableCreatePayment"));
      }

      setPayment(data.payment);
      setMessage(data.message || t("paymentCreated"));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("unableCreatePayment")
      );
    } finally {
      setLoading(false);
    }
  }

  async function submitProof(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!payment) return;

    try {
      setSubmitting(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/payments/submit-proof", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          paymentId: payment.id,
          transactionRef: transactionRef.trim(),
          payerReference: payerReference.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || t("unableSubmitPayment")
        );
      }

      setPayment((previous) =>
        previous
          ? {
              ...previous,
              status: "UNDER_REVIEW",
            }
          : previous
      );

      setMessage(
        data.message || t("paymentSubmitted")
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t("unableSubmitPayment")
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-7 rounded-2xl border border-white/20 bg-white/10 p-5 backdrop-blur sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        {accessType === "FREE" && (
          <span className="rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-extrabold text-emerald-100">
            {t("freeCourse")}
          </span>
        )}

        {accessType === "MEMBERSHIP" && (
          <span className="rounded-full bg-amber-200 px-3 py-1 text-xs font-extrabold text-slate-900 dark:bg-blue-400/20 dark:text-blue-100">
            {t("lifetimeMembership")}
          </span>
        )}

        {accessType === "PAID" && (
          <span className="rounded-full bg-violet-300/20 px-3 py-1 text-xs font-extrabold text-violet-100">
            {t("individualPurchase")}
          </span>
        )}

        {certificateEnabled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-300/20 px-3 py-1 text-xs font-bold text-amber-100">
            <Award size={13} />
            {t("certificateAvailable")}
          </span>
        )}
      </div>

      {accessType === "FREE" && (
        <div className="mt-4">
          <p className="text-xl font-black text-white">
            {t("freeAccess")}
          </p>
          <p className="mt-1 text-sm text-blue-100">
            {t("signInStart")}
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-blue-700 hover:bg-blue-50"
          >
            <LockKeyhole size={16} />
            {t("signInToLearn")}
          </Link>
        </div>
      )}

      {accessType === "MEMBERSHIP" && (
        <div className="mt-4">
          <p className="text-xl font-black text-white">
            {t("membershipIncluded")}
          </p>
          <p className="mt-1 text-sm text-blue-100">
            {t("activateMembership")}
          </p>
          <NextLink
            href="/payment"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-blue-700 hover:bg-blue-50"
          >
            <LockKeyhole size={16} />
            {t("getMembership")}
          </NextLink>
        </div>
      )}

      {accessType === "PAID" && (
        <div className="mt-4">
          <p className="text-sm font-semibold text-blue-100">
            {t("oneTimePrice")}
          </p>

          <p className="mt-1 text-3xl font-black text-white">
            {formattedPrice(price)}
          </p>

          {!payment && (
            <button
              type="button"
              onClick={createPayment}
              disabled={
                loading ||
                !price ||
                !Number.isFinite(Number(price)) ||
                Number(price) <= 0
              }
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-extrabold text-blue-700 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CreditCard size={17} />
              {loading ? t("creatingPayment") : t("buyCourse")}
            </button>
          )}

          {payment && (
            <div className="mt-5 rounded-xl border border-white/20 bg-slate-950/20 p-4">
              <p className="text-sm font-bold text-white">
                {t("paymentReference")}: {payment.id}
              </p>

              <p className="mt-1 text-sm text-blue-100">
                {t("amount")}: {formattedPrice(payment.amount)}
              </p>

              {payment.status === "UNDER_REVIEW" && (
                <div className="mt-4 rounded-lg bg-amber-400/15 p-4">
                  <p className="flex items-center gap-2 font-bold text-amber-100">
                    <CheckCircle2 size={18} />
                    {t("paymentUnderReview")}
                  </p>

                  <p className="mt-2 text-sm leading-6 text-blue-100">
                    {t("verificationMessage")}
                  </p>
                </div>
              )}

              {payment.status === "PENDING" && (
                <>
                  <div className="mt-4 rounded-xl bg-white p-4 text-center text-slate-900">
                    <p className="font-extrabold">
                      {t("scanUpi")}
                    </p>

                    <Image
                      src="/images/upi-qr.png"
                      alt="UPI payment QR code"
                      width={210}
                      height={210}
                      className="mx-auto mt-3 h-auto w-[210px]"
                    />

                    <p className="mt-2 text-sm font-bold">
                      {t("payee")}: Gohil
                    </p>

                    <p className="text-sm">
                      {t("upiId")}: Test@oksbi
                    </p>

                    <p className="mt-2 text-lg font-black">
                      {formattedPrice(payment.amount)}
                    </p>
                  </div>

                  <form
                    onSubmit={submitProof}
                    className="mt-5 space-y-3"
                  >
                    <div>
                      <label
                        htmlFor="course-transaction-ref"
                        className="mb-1 block text-sm font-bold text-white"
                      >
                        {t("transactionReference")} *
                      </label>

                      <input
                        id="course-transaction-ref"
                        value={transactionRef}
                        onChange={(event) =>
                          setTransactionRef(event.target.value)
                        }
                        required
                        minLength={4}
                        maxLength={200}
                        placeholder={t("transactionRequired")}
                        className="w-full rounded-lg border border-white/20 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="course-payer-reference"
                        className="mb-1 block text-sm font-bold text-white"
                      >
                        {t("payerReference")}
                      </label>

                      <input
                        id="course-payer-reference"
                        value={payerReference}
                        onChange={(event) =>
                          setPayerReference(event.target.value)
                        }
                        maxLength={200}
                        placeholder={t("yourUpiId")}
                        className="w-full rounded-lg border border-white/20 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-blue-300"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        submitting ||
                        transactionRef.trim().length < 4
                      }
                      className="w-full rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting
                        ? t("submitting")
                        : t("submitPayment")}
                    </button>
                  </form>
                </>
              )}

              {payment.status !== "PENDING" &&
                payment.status !== "UNDER_REVIEW" && (
                  <div className="mt-4 rounded-lg bg-white/10 p-4">
                    <p className="text-sm font-bold text-white">
                      {t("paymentStatus")}: {payment.status}
                    </p>
                    <p className="mt-2 text-sm text-blue-100">
                      {t("refreshAccess")}
                    </p>
                  </div>
                )}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg bg-red-500/15 p-3 text-sm font-semibold text-red-100">
          {error}
        </p>
      )}

      {message && (
        <p className="mt-4 rounded-lg bg-emerald-500/15 p-3 text-sm font-semibold text-emerald-100">
          {message}
        </p>
      )}
    </div>
  );
}
