export type PaymentHistoryItem = {
  id: string;
  createdAt: Date;
  method: string;
  network: string | null;
  amount: string;
  currency: string;
  transactionRef: string | null;
  payerReference: string | null;
  status: string;
  adminNote: string | null;
  purpose: string;
  destinationSnapshot: unknown;
};

function destinationDetails(value: unknown): [string, string][] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];

  const data = value as Record<string, unknown>;
  return [
    ["Destination", data.label],
    ["UPI ID", data.upiId],
    ["Payee", data.payeeName],
    ["Wallet Address", data.address],
  ].filter(
    (item): item is [string, string] =>
      typeof item[1] === "string" && item[1].trim().length > 0,
  );
}

function statusStyle(status: string) {
  switch (status) {
    case "CONFIRMED":
      return "border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200";
    case "REJECTED":
      return "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/70 dark:text-rose-200";
    case "UNDER_REVIEW":
      return "border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/70 dark:text-amber-200";
    case "PENDING":
      return "border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-200";
    case "CANCELLED":
      return "border border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300";
    default:
      return "border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
  }
}

function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
        {label}
      </p>
      <div className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
        {children}
      </div>
    </div>
  );
}

export default function PaymentHistory({
  payments,
}: {
  payments: PaymentHistoryItem[];
}) {
  return (
    <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:p-6">
      <div className="mb-5">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-indigo-700 dark:text-indigo-300">
          Account records
        </p>
        <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-950 dark:text-white">
          Payment Transaction History
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
          Your previous payment submissions and verification records.
        </p>
      </div>

      {payments.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center dark:border-slate-700 dark:bg-slate-800/60">
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            No payment transactions found
          </p>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Your payment history will appear here after you make a payment.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {payments.map((payment) => {
            const destination = destinationDetails(payment.destinationSnapshot);

            return (
              <article
                key={payment.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.04)] dark:border-slate-700 dark:bg-slate-950/60 dark:shadow-none sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold uppercase tracking-wide text-slate-900 dark:text-white">
                      {payment.purpose.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 break-all text-xs text-slate-600 dark:text-slate-400">
                      Payment ID: {payment.id}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                      {new Date(payment.createdAt).toLocaleString("en-IN", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      })}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${statusStyle(payment.status)}`}
                  >
                    {payment.status.replaceAll("_", " ")}
                  </span>
                </div>

                <div className="mt-5 grid gap-x-5 gap-y-4 rounded-lg bg-slate-50 p-4 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Amount">
                    {payment.currency} {payment.amount}
                  </Field>
                  <Field label="Payment Method">{payment.method}</Field>
                  <Field label="Network">{payment.network || "—"}</Field>

                  <Field label="UTR / Transaction Hash" className="sm:col-span-2 lg:col-span-3">
                    <span className="font-mono text-xs sm:text-sm">
                      {payment.transactionRef || "Not submitted"}
                    </span>
                  </Field>

                  {payment.payerReference && (
                    <Field label="Payer Reference" className="sm:col-span-2 lg:col-span-3">
                      {payment.payerReference}
                    </Field>
                  )}
                </div>

                {destination.length > 0 && (
                  <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                    <p className="mb-3 text-xs font-bold uppercase tracking-[0.12em] text-slate-700 dark:text-slate-300">
                      Payment Destination Snapshot
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {destination.map(([label, value]) => (
                        <Field key={label} label={label}>
                          {value}
                        </Field>
                      ))}
                    </div>
                  </div>
                )}

                {payment.adminNote && (
                  <div className="mt-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950/50">
                    <p className="text-xs font-bold uppercase tracking-wide text-indigo-800 dark:text-indigo-300">
                      Admin Remarks
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-indigo-950 dark:text-indigo-100">
                      {payment.adminNote}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
