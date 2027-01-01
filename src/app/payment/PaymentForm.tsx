"use client";

import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Copy,
  CreditCard,
  Fingerprint,
  LockKeyhole,
  QrCode,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";

type PaymentMethod = "QR" | "UPI" | "USDT";
type Network = "BEP20" | "POLYGON";

type Destination = {
  id: string;
  label: string;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

type Destinations = {
  qr: Destination[];
  upi: Destination[];
  bep20: Destination[];
  polygon: Destination[];
};

type DestinationSnapshot = {
  id?: string;
  label?: string;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
  network?: string;
};

type PaymentInfo = {
  id: string;
  amount: string;
  currency: string;
  status: string;
  method: string;
  network: string | null;
  destinationSnapshot: DestinationSnapshot | null;
};

function formatAmount(amount: number, currency: string) {
  if (!Number.isFinite(amount)) return "Not configured";

  if (currency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  }

  return `${amount.toLocaleString("en-US", {
    maximumFractionDigits: 8,
  })} USDT`;
}

function statusPresentation(status: string) {
  if (status === "CONFIRMED") {
    return {
      label: "Payment confirmed",
      description: "Your membership payment has been verified.",
      icon: BadgeCheck,
      classes:
        "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
    };
  }

  if (status === "UNDER_REVIEW") {
    return {
      label: "Under review",
      description: "Your payment reference has been submitted for verification.",
      icon: Clock3,
      classes:
        "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
    };
  }

  if (status === "REJECTED") {
    return {
      label: "Payment rejected",
      description: "Please review the administrator's remarks below.",
      icon: XCircle,
      classes:
        "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200",
    };
  }

  return {
    label: "Awaiting payment",
    description: "Complete the transfer and submit your payment reference.",
    icon: Clock3,
    classes:
      "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/50 dark:text-sky-200",
  };
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">
      {children}
    </label>
  );
}

export default function PaymentForm({
  initialPayment,
  hasConfirmedPayment,
  isDemo,
  membershipPriceInr,
  membershipEnabled,
  membershipUsdtInrRate,
  membershipUsdtEnabled,
  canPayWithUsdt,
  destinations,
}: {
  initialPayment: PaymentInfo | null;
  hasAccess?: boolean;
  hasConfirmedPayment: boolean;
  isDemo: boolean;
  membershipPriceInr: number | null;
  membershipEnabled: boolean;
  membershipUsdtInrRate: number;
  membershipUsdtEnabled: boolean;
  canPayWithUsdt: boolean;
  destinations: Destinations;
}) {
  const [payment, setPayment] = useState<PaymentInfo | null>(initialPayment);
  const [method, setMethod] = useState<PaymentMethod>("QR");
  const [network, setNetwork] = useState<Network>("BEP20");
  const [destinationId, setDestinationId] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [payerReference, setPayerReference] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");

  const isPending = payment?.status === "PENDING";
  const isUnderReview = payment?.status === "UNDER_REVIEW";
  const usdtPaymentEnabled = membershipUsdtEnabled && canPayWithUsdt;

  const availableDestinations =
    method === "QR"
      ? destinations.qr
      : method === "UPI"
        ? destinations.upi
        : network === "BEP20"
          ? destinations.bep20
          : destinations.polygon;

  const selectedDestination = availableDestinations.find(
    (item) => item.id === destinationId,
  );

  const selectedPrice = method === "USDT" ? (membershipPriceInr !== null && membershipUsdtInrRate > 0 ? Math.round((membershipPriceInr / membershipUsdtInrRate) * 1e8) / 1e8 : null) : membershipPriceInr;
  const selectedCurrency = method === "USDT" ? "USDT" : "INR";
  const currentAmount = payment ? Number(payment.amount) : selectedPrice;
  const formattedAmount =
    currentAmount !== null
      ? formatAmount(currentAmount, payment?.currency ?? selectedCurrency)
      : "Not configured";

  const referenceIsUsdt = payment?.method === "USDT";
  const referencePattern = referenceIsUsdt
    ? "^0x[a-fA-F0-9]{64}$"
    : "^\\d{12}$";
  const referencePlaceholder = referenceIsUsdt
    ? "0x followed by 64 hexadecimal characters"
    : "Enter your 12-digit UTR number";

  async function copyValue(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label); window.setTimeout(() => setCopied((current) => current === label ? "" : current), 2000);
    } catch {
      setCopied("Unable to copy. Please select and copy the text manually.");
    }
  }

  async function createPayment() {
    if (method === "USDT" && !usdtPaymentEnabled) {
      setMessage("USDT payments are not enabled for your account.");
      return;
    }

    if (!selectedDestination) {
      setMessage("Please select an available payment destination.");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/payments/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          method,
          destinationId: selectedDestination.id,
          ...(method === "USDT" && { network }),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to create payment.");
      }

      setPayment(data.payment);
      setDestinationId("");
      setTransactionRef("");
      setPayerReference("");
      setMessage(data.message || "Payment request created successfully.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Request failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function submitReference(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payment) return;

    const reference = transactionRef.trim();
    const validReference = referenceIsUsdt
      ? /^0x[a-fA-F0-9]{64}$/.test(reference)
      : /^\d{12}$/.test(reference);

    if (!validReference) {
      setMessage(
        referenceIsUsdt
          ? "Enter a valid transaction hash: 0x followed by 64 hexadecimal characters."
          : "Enter an exactly 12-digit UTR number.",
      );
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/payments/submit-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: payment.id,
          transactionRef: reference,
          payerReference: payerReference.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Submission failed.");
      }

      setPayment((current) =>
        current
          ? {
              ...current,
              ...data.payment,
              destinationSnapshot: current.destinationSnapshot,
            }
          : current,
      );

      setMessage(
        data.message || "Payment reference submitted for verification.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Request failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  const snapshot = payment?.destinationSnapshot;
  const paymentStatus = payment ? statusPresentation(payment.status) : null;
  const StatusIcon = paymentStatus?.icon;

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#f4f7fc] px-3 py-6 text-slate-900 dark:bg-[#080f1e] dark:text-white sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-sky-100 via-blue-100 to-indigo-100 px-6 py-8 text-slate-900 shadow-xl dark:from-[#071a3d] dark:via-[#123b82] dark:to-[#312e81] dark:text-white shadow-blue-950/10 sm:px-9 sm:py-10">
          <div className="pointer-events-none absolute -right-16 -top-28 h-72 w-72 rounded-full border-[36px] border-white/10" />
          <div className="pointer-events-none absolute -bottom-36 right-1/3 h-72 w-72 rounded-full bg-cyan-300/10 blur-3xl" />
          <div className="relative flex flex-col justify-between gap-7 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/70 px-3 py-1.5 text-xs font-semibold tracking-wide text-blue-800 dark:border-white/20 dark:bg-white/10 dark:text-blue-50">
                <ShieldCheck size={15} />
                SECURE MEMBERSHIP PAYMENT
              </div>
              <p className="mt-5 text-xs font-bold tracking-[0.22em] text-blue-800 dark:text-blue-100">
                DIGITAL WORLD
              </p>
              <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
                Lifetime learning access
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-700 dark:text-blue-100 sm:text-base">
                One simple payment. A world of learning opportunities. Choose
                your preferred payment method and follow the secure steps.
              </p>
            </div>
            <div className="flex items-center gap-3 self-start rounded-2xl border border-blue-200 bg-white/70 px-4 py-3 backdrop-blur dark:border-white/20 dark:bg-white/10 md:self-auto">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700 dark:bg-white/15 dark:text-blue-100">
                <LockKeyhole size={20} />
              </span>
              <span>
                <span className="block text-sm font-bold">Protected process</span>
                <span className="mt-0.5 block text-xs text-slate-600 dark:text-blue-100">
                  Manual payment verification
                </span>
              </span>
            </div>
          </div>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
          <section className="min-w-0 space-y-6">
            {hasConfirmedPayment ? (
              <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm dark:border-emerald-900 dark:bg-slate-900 sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <CheckCircle2 size={26} />
                  </span>
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-300">
                      Membership active
                    </p>
                    <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                      Lifetime access is active
                    </h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      Your lifetime membership payment has been confirmed. No further membership payment is required.
                    </p>
                  </div>
                </div>
              </div>
            ) : isDemo ? (
              <div className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm dark:border-amber-900 dark:bg-slate-900 sm:p-8">
                <div className="flex items-start gap-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
                    <CircleAlert size={25} />
                  </span>
                  <div>
                    <h2 className="text-xl font-bold">Demo account</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                      Demo accounts can explore the platform but cannot make
                      real membership payments.
                    </p>
                  </div>
                </div>
              </div>
            ) : payment && (isPending || isUnderReview) ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
                      Payment request
                    </p>
                    <h2 className="mt-1 text-2xl font-black">Complete your payment</h2>
                    <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                      Use the exact destination and amount shown below.
                    </p><div className="mt-5"><FieldLabel>Select another payment method</FieldLabel><select value={method} onChange={(event) => { setMethod(event.target.value as PaymentMethod); setDestinationId(""); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="QR">QR Code - INR</option><option value="UPI">UPI Transfer - INR</option><option value="USDT" disabled={!usdtPaymentEnabled}>USDT - Wallet</option></select><p className="mt-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm font-bold text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-300">An existing payment is active. You may select another method, but cannot create another request until the existing payment is resolved.</p></div>
                  </div>
                  {paymentStatus && StatusIcon && (
                    <span
                      className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold ${paymentStatus.classes}`}
                    >
                      <StatusIcon size={15} />
                      {paymentStatus.label}
                    </span>
                  )}
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/80">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Total payment amount
                    </p>
                    <p className="mt-2 text-3xl font-black tracking-tight text-slate-950 dark:text-white">
                      {formattedAmount}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/80">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Payment method
                    </p>
                    <p className="mt-2 text-xl font-bold text-slate-950 dark:text-white">
                      {payment.method}
                      {payment.network ? " - " + payment.network : ""}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      ID: <span className="font-mono">{payment.id}</span>
                    </p>
                  </div>
                </div>

                {snapshot && (
                  <div className="mt-5 rounded-2xl border border-slate-200 p-5 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <Fingerprint size={18} className="text-indigo-600 dark:text-indigo-400" />
                      <h3 className="font-bold">Verified destination details</h3>
                    </div>
                    {snapshot.label && (
                      <p className="mt-3 text-sm font-semibold">{snapshot.label}</p>
                    )}
                    {snapshot.network && (
                      <p className="mt-1 text-xs text-slate-500">
                        Network: {snapshot.network}
                      </p>
                    )}
                    {snapshot.imageUrl && (
                      <div className="mt-4 flex justify-center rounded-2xl bg-slate-50 p-4 dark:bg-slate-800">
                        <img
                          src={snapshot.imageUrl}
                          alt="Selected payment QR code"
                          className="h-auto w-full max-w-64 rounded-xl border border-slate-200 bg-white p-2"
                        />
                      </div>
                    )}
                    {snapshot.payeeName && (
                      <p className="mt-4 text-sm">
                        Payee: <strong>{snapshot.payeeName}</strong>
                      </p>
                    )}
                    {snapshot.upiId && (
                      <div className="mt-4">
                        <FieldLabel>UPI ID</FieldLabel>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 flex-1 break-all rounded-xl bg-slate-50 px-3 py-3 font-semibold dark:bg-slate-800">
                            {snapshot.upiId}
                          </p>
                          <button
                            type="button"
                            onClick={() => copyValue(snapshot.upiId!, "UPI ID")}
                            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold ${copied === "UPI ID" ? "border-blue-900 bg-blue-900 !text-white hover:bg-blue-950 dark:border-blue-800 dark:bg-blue-900 dark:hover:bg-blue-950" : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}
                          >
                            {copied === "UPI ID" ? "Copied!" : <><Copy size={15} /> Copy</>}
                          </button>
                        </div>
                      </div>
                    )}
                    {snapshot.address && (
                      <div className="mt-4">
                        <FieldLabel>USDT wallet address</FieldLabel>
                        <p className="break-all rounded-xl bg-slate-50 p-3 font-mono text-sm dark:bg-slate-800">
                          {snapshot.address}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            copyValue(snapshot.address!, "Wallet address")
                          }
                          className={`mt-2 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${copied === "Wallet address" ? "border-blue-900 bg-blue-900 !text-white hover:bg-blue-950 dark:border-blue-800 dark:bg-blue-900 dark:hover:bg-blue-950" : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}
                        >
                          {copied === "Wallet address" ? "Copied!" : <><Copy size={15} /> Copy wallet address</>}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {isPending && (
                  <>
                    <div className="mt-5 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <CircleAlert size={19} className="mt-0.5 shrink-0" />
                      <p>
                        Transfer only to the destination displayed above.
                        Verify the recipient, amount, currency and network
                        before sending. Do not send USDT on any other network.
                      </p>
                    </div>
                    <form onSubmit={submitReference} className="mt-7 space-y-5">
                      <div>
                        <FieldLabel>
                          {referenceIsUsdt
                            ? "Blockchain transaction hash"
                            : "12-digit UTR number"}
                        </FieldLabel>
                        <input
                          id="transactionRef"
                          value={transactionRef}
                          onChange={(event) => setTransactionRef(event.target.value)}
                          required
                          maxLength={referenceIsUsdt ? 66 : 12}
                          minLength={referenceIsUsdt ? 66 : 12}
                          pattern={referencePattern}
                          title={
                            referenceIsUsdt
                              ? "Enter 0x followed by 64 hexadecimal characters."
                              : "Enter exactly 12 digits."
                          }
                          spellCheck={false}
                          autoComplete="off"
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950"
                          placeholder={referencePlaceholder}
                        />
                        <p className="mt-2 text-xs text-slate-500">
                          {referenceIsUsdt
                            ? "Enter the transaction hash from your external wallet."
                            : "Enter the 12-digit UTR shown by your bank or UPI app."}
                        </p>
                      </div>
                      <div>
                        <FieldLabel>Payer reference (optional)</FieldLabel>
                        <input
                          id="payerReference"
                          value={payerReference}
                          onChange={(event) => setPayerReference(event.target.value)}
                          maxLength={200}
                          className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950"
                          placeholder="Your payer name or reference"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-wait disabled:opacity-50"
                      >
                        {busy ? "Submitting..." : "Submit payment for verification"}
                        {!busy && <ArrowRight size={17} />}
                      </button>
                    </form>
                  </>
                )}

                {isUnderReview && paymentStatus && (
                  <div className={`mt-5 flex gap-3 rounded-2xl border p-4 text-sm leading-6 ${paymentStatus.classes}`}>
                    <Clock3 size={20} className="mt-0.5 shrink-0" />
                    <p>{paymentStatus.description} Access remains locked until an administrator independently verifies and confirms the payment.</p>
                  </div>
                )}

                {payment.status === "REJECTED" && paymentStatus && (
                  <div className={`mt-5 flex gap-3 rounded-2xl border p-4 text-sm leading-6 ${paymentStatus.classes}`}>
                    <XCircle size={20} className="mt-0.5 shrink-0" />
                    <p>{paymentStatus.description} Please contact support if you need help.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-600 dark:text-indigo-400">
                    Choose your payment
                  </p>
                  <h2 className="mt-1 text-2xl font-black">Select a payment method</h2>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    Choose one of the available options to continue.
                  </p>
                </div>

                <div className="mt-6"><FieldLabel>Select payment method</FieldLabel><select value={method} onChange={(event) => { setMethod(event.target.value as PaymentMethod); setDestinationId(""); setMessage(""); }} className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="QR" disabled={!membershipEnabled || membershipPriceInr === null}>QR Code - INR</option><option value="UPI" disabled={!membershipEnabled || membershipPriceInr === null}>UPI Transfer - INR</option><option value="USDT" disabled={!usdtPaymentEnabled || membershipPriceInr === null || membershipUsdtInrRate <= 0}>USDT - Wallet</option></select></div>{method === "USDT" && (
                  <div className="mt-6">
                    <FieldLabel>Select USDT network</FieldLabel>
                    <div className="grid grid-cols-2 gap-3">
                      {([
                        ["BEP20", "BNB Smart Chain"],
                        ["POLYGON", "Polygon network"],
                      ] as const).map(([value, description]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setNetwork(value);
                            setDestinationId("");
                          }}
                          className={`rounded-2xl border p-4 text-left transition ${
                            network === value
                              ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20 dark:border-indigo-400 dark:bg-indigo-950/50"
                              : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                          }`}
                        >
                          <span className="block font-bold">{value}</span>
                          <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                            {description}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-6">
                  <FieldLabel>Select payment destination</FieldLabel>
                  {availableDestinations.length > 0 ? (
                    <select
                      id="destination"
                      value={destinationId}
                      onChange={(event) => setDestinationId(event.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm outline-none focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 dark:border-slate-700 dark:bg-slate-950"
                    >
                      <option value="">Choose a destination</option>
                      {availableDestinations.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                      <CircleAlert size={18} className="shrink-0" />
                      No active destination is configured for this payment
                      method. Please contact the administrator.
                    </div>
                  )}
                </div>

                <div className="mt-6 rounded-2xl bg-gradient-to-br from-white to-slate-50 p-5 text-slate-900 shadow-sm ring-1 ring-slate-200 dark:from-slate-800 dark:to-slate-900 dark:text-white dark:ring-slate-700">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-300">
                    Amount to pay
                  </p>
                  <p className="mt-2 text-3xl font-black tracking-tight">
                    {selectedPrice !== null
                      ? formatAmount(selectedPrice, selectedCurrency)
                      : "Not configured"}
                  </p>
                  {method === "USDT" && (
                    <p className="mt-2 max-w-xl text-xs leading-5 text-slate-600 dark:text-slate-300">
                      USDT transfer amount is calculated from the INR membership price using ₹{membershipUsdtInrRate} per USDT. Transfer from an external wallet; your internal USDT wallet will not be debited.
                    </p>
                  )}
                </div>

                {selectedDestination && (
                  <div className="mt-5 rounded-2xl border border-slate-200 p-5 dark:border-slate-700">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.15em] text-indigo-600 dark:text-indigo-400">
                          Destination preview
                        </p>
                        <h3 className="mt-1 font-bold">{selectedDestination.label}</h3>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                        Available
                      </span>
                    </div>

                    {method === "QR" && selectedDestination.imageUrl && (
                      <div className="mt-4 flex justify-center rounded-2xl bg-slate-50 p-4 dark:bg-slate-800">
                        <img
                          src={selectedDestination.imageUrl}
                          alt={`Payment QR code: ${selectedDestination.label}`}
                          className="h-auto w-full max-w-64 rounded-xl border border-slate-200 bg-white p-2"
                        />
                      </div>
                    )}

                    {method === "UPI" && (
                      <div className="mt-4 space-y-3">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          Payee: <strong className="text-slate-900 dark:text-white">{selectedDestination.payeeName}</strong>
                        </p>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="min-w-0 flex-1 break-all rounded-xl bg-slate-50 p-3 text-sm font-semibold dark:bg-slate-800">
                            {selectedDestination.upiId}
                          </p>
                          {selectedDestination.upiId && (
                            <button
                              type="button"
                              onClick={() => copyValue(selectedDestination.upiId!, "UPI ID")}
                              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold ${copied === "UPI ID" ? "border-blue-900 bg-blue-900 !text-white hover:bg-blue-950 dark:border-blue-800 dark:bg-blue-900 dark:hover:bg-blue-950" : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}
                            >
                              {copied === "UPI ID" ? "Copied!" : <><Copy size={15} /> Copy</>}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {method === "USDT" && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {network} wallet address
                        </p>
                        <p className="mt-2 break-all rounded-xl bg-slate-50 p-3 font-mono text-sm dark:bg-slate-800">
                          {selectedDestination.address}
                        </p>
                        {selectedDestination.address && (
                          <button
                            type="button"
                            onClick={() =>
                              copyValue(selectedDestination.address!, "Wallet address")
                            }
                            className={`mt-3 inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${copied === "Wallet address" ? "border-blue-900 bg-blue-900 !text-white hover:bg-blue-950 dark:border-blue-800 dark:bg-blue-900 dark:hover:bg-blue-950" : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"}`}
                          >
                            {copied === "Wallet address" ? "Copied!" : <><Copy size={15} /> Copy wallet address</>}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={createPayment}
                  disabled={
                    busy ||
                    !selectedDestination ||
                    !selectedPrice ||
                    (method === "USDT"
                      ? !usdtPaymentEnabled
                      : !membershipEnabled)
                  }
                  className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-indigo-600/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? "Please wait..." : `Create ${selectedCurrency} payment request`}
                  {!busy && <ArrowRight size={17} />}
                </button>
              </div>
            )}
          </section>

          <aside className="space-y-5">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-200 text-blue-950 dark:bg-slate-800 dark:text-white">
                  <Banknote size={20} color="#0f172a" className="dark:text-blue-200" />
                </span>
                <div>
                  <h2 className="font-bold !text-slate-900 dark:!text-white">Membership pricing</h2>
                  <p className="text-xs !text-slate-700 dark:!text-slate-300">Configured by administrator</p>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold !text-black dark:!text-white">INR - QR / UPI</span>
                  <strong className="text-right font-bold !text-black dark:!text-white">
                    {membershipPriceInr !== null
                      ? formatAmount(membershipPriceInr, "INR")
                      : "Not configured"}
                  </strong>
                </div>
                <div className="h-px bg-slate-100 dark:bg-slate-800" />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-bold !text-black dark:!text-white">USDT - Wallet</span>
                  <strong className="text-right font-bold !text-black dark:!text-white">
                    {membershipPriceInr !== null && membershipUsdtInrRate > 0 ? formatAmount(Math.round((membershipPriceInr / membershipUsdtInrRate) * 1e8) / 1e8, "USDT") : "Not configured"}
                  </strong>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-200 text-blue-950 dark:bg-slate-800 dark:text-white">
                  <ShieldCheck size={20} color="#064e3b" className="dark:text-emerald-200" />
                </span>
                <h2 className="font-bold !text-slate-900 dark:!text-white">How it works</h2>
              </div>
              <ol className="mt-5 space-y-4">
                {[
                  ["01", "Choose a method", "Select QR, UPI or a supported USDT network."],
                  ["02", "Transfer payment", "Pay the exact amount to the displayed destination."],
                  ["03", "Submit reference", "Enter your UTR or blockchain transaction hash."],
                  ["04", "Admin verification", "Your payment is checked before access is activated."],
                ].map(([number, title, description]) => (
                  <li key={number} className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-black text-indigo-700 dark:bg-slate-800 dark:text-indigo-300">
                      {number}
                    </span>
                    <span>
                      <span className="block text-sm font-bold !text-slate-900 dark:!text-white">{title}</span>
                      <span className="mt-1 block text-xs leading-5 !text-slate-700 dark:!text-slate-300">
                        {description}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <LockKeyhole size={17} color="#0f172a" className="dark:text-blue-200" />
                <h2 className="text-sm font-bold !text-slate-900 dark:!text-white">Payment safety</h2>
              </div>
              <ul className="mt-3 space-y-2 text-xs leading-5 !text-slate-700 dark:!text-slate-300">
                <li>Always verify the payment destination before transferring.</li>
                <li>USDT is accepted only on BEP20 and Polygon.</li>
                <li>Payment references are reviewed by an administrator.</li>
                <li>Access is not activated automatically after submission.</li>
              </ul>
            </div>
          </aside>
        </div>

        {message && (
          <div className="mx-auto mt-5 max-w-6xl space-y-2">
            {message && (
              <p
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm ${message.includes("already have a membership payment") ? "border-red-300 bg-red-50 font-bold text-red-900 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200" : "border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"}`}
              >
                {message}
              </p>
            )}
          </div>
        )}

        <div className="mt-7">
          <a
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 transition hover:gap-3 dark:text-indigo-400"
          >
            <ArrowLeft size={16} />
            Back to dashboard
          </a>
        </div>
      </div>
    </main>
  );
}
