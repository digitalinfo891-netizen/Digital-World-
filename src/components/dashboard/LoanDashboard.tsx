
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type Asset = "INR" | "USDT" | "SMO" | "SST" | "SMM";
type Method = "QR" | "UPI" | "USDT";

type Repayment = {
  id: string;
  method: Method;
  status: string;
  paymentAmount: string;
  paymentCurrency: string;
  loanAmount: string;
  usdtInrRateSnapshot: string | null;
  assetInrRateSnapshot: string | null;
  network: string | null;
  transactionRef: string;
  proofUrl: string;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
};

type Loan = {
  id: string;
  asset: Asset;
  principal: string;
  outstanding: string;
  status: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  repayments: Repayment[];
};

type Wallet = {
  id: string;
  asset: Asset;
  balance: string;
  updatedAt: string;
};

type Transaction = {
  id: string;
  loanId: string;
  type: string;
  amount: string;
  walletBalanceBefore: string | null;
  walletBalanceAfter: string | null;
  outstandingBefore: string;
  outstandingAfter: string;
  reference: string | null;
  note: string | null;
  createdAt: string;
};

type Destination = {
  id: string;
  label: string;
  enabled: boolean;
  imageUrl?: string;
  upiId?: string;
  payeeName?: string;
  address?: string;
};

type DestinationResponse = {
  qr: Destination[];
  upi: Destination[];
  bep20: Destination[];
  polygon: Destination[];
};

type OverviewResponse = {
  member: { id: string; name: string | null };
  summary: {
    totalLoans: number;
    activeLoans: number;
    closedLoans: number;
    outstandingByAsset: Record<string, string>;
  };
  wallets: Wallet[];
  loans: Loan[];
  transactions: Transaction[];
};

type CreditTransaction = {
  id: string;
  type: string;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  description: string;
  createdAt: string;
};

type CreditWalletData = {
  id: string | null;
  balance: string;
  updatedAt: string | null;
  transactions: CreditTransaction[];
  activation: {
    id: string;
    feeAmount: string;
    activatedAt: string;
  } | null;
};

type RateResponse = {
  usdtInr: string;
  tokens: Record<
    string,
    { rateInr: string | null; conversionEnabled: boolean }
  >;
};

const ASSETS: Asset[] = ["INR", "USDT", "SMO", "SST", "SMM"];

const EMPTY_DESTINATIONS: DestinationResponse = {
  qr: [],
  upi: [],
  bep20: [],
  polygon: [],
};

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-500 dark:focus:border-purple-500 focus:ring-2 focus:ring-orange-100 dark:ring-purple-950 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-purple-950";

const buttonClass =
  "rounded-xl bg-orange-600 dark:bg-purple-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-orange-700 dark:hover:bg-purple-600 disabled:cursor-not-allowed disabled:opacity-50";

function money(value: string | number | null | undefined, asset = "") {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return `0 ${asset}`.trim();

  return `${amount.toLocaleString("en-IN", {
    maximumFractionDigits: 8,
  })} ${asset}`.trim();
}

function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function statusClass(status: string) {
  if (["ACTIVE", "APPROVED", "COMPLETED", "CLOSED"].includes(status)) {
    return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
  }

  if (["REJECTED", "CANCELLED"].includes(status)) {
    return "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300";
  }

  return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
}

function Status({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${statusClass(value)}`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function SectionTitle({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
        {title}
      </h2>
      {description && (
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {description}
        </p>
      )}
    </div>
  );
}

export default function LoanDashboard() {
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [creditWallet, setCreditWallet] = useState<CreditWalletData>({
    id: null,
    balance: "0",
    updatedAt: null,
    transactions: [],
    activation: null,
  });
  const [creditWalletError, setCreditWalletError] = useState("");
  const [destinations, setDestinations] =
    useState<DestinationResponse>(EMPTY_DESTINATIONS);
  const [rates, setRates] = useState<RateResponse>({
    usdtInr: "100",
    tokens: {},
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedLoanId, setSelectedLoanId] = useState("");
  const [internalAmount, setInternalAmount] = useState("");
  const [internalBusy, setInternalBusy] = useState(false);

  const [method, setMethod] = useState<Method>("QR");
  const [network, setNetwork] = useState("BEP20");
  const [destinationId, setDestinationId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [transactionRef, setTransactionRef] = useState("");
  const [payerReference, setPayerReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [externalBusy, setExternalBusy] = useState(false);

  const selectedLoan = useMemo(
    () => overview?.loans.find((loan) => loan.id === selectedLoanId) ?? null,
    [overview, selectedLoanId],
  );

  const availableDestinations = useMemo(() => {
    if (method === "QR") return destinations.qr;
    if (method === "UPI") return destinations.upi;
    return network === "BEP20"
      ? destinations.bep20
      : destinations.polygon;
  }, [destinations, method, network]);

  const selectedDestination = useMemo(
    () =>
      availableDestinations.find((item) => item.id === destinationId) ?? null,
    [availableDestinations, destinationId],
  );

  const loadData = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);

    setError("");

    try {
      const [overviewResponse, destinationResponse, creditResponse] =
        await Promise.all([
          fetch("/api/loans/me", { cache: "no-store" }),
          fetch("/api/loans/payment-destinations", { cache: "no-store" }),
          fetch("/api/dashboard/credit-wallet", { cache: "no-store" }),
        ]);

      const overviewData = await overviewResponse.json();
      const destinationData = await destinationResponse.json();
      const creditData = await creditResponse.json();

      if (!overviewResponse.ok) {
        throw new Error(overviewData.error ?? "Unable to load credit information.");
      }

      if (!destinationResponse.ok) {
        throw new Error(
          destinationData.error ?? "Unable to load payment destinations.",
        );
      }

      setOverview(overviewData);

      if (creditResponse.ok && creditData.wallet) {
        setCreditWallet({
          ...(creditData.wallet as Omit<CreditWalletData, "activation">),
          activation: creditData.activation ?? null,
        });
        setCreditWalletError("");
      } else {
        setCreditWalletError(
          creditData.error ?? "Unable to load your credit wallet.",
        );
      }

      setDestinations(destinationData.destinations ?? EMPTY_DESTINATIONS);
      setRates(destinationData.rates ?? { usdtInr: "100", tokens: {} });

      setSelectedLoanId((current) => {
        if (current && overviewData.loans?.some(
          (loan: Loan) => loan.id === current,
        )) {
          return current;
        }

        return (
          overviewData.loans?.find(
            (loan: Loan) => loan.status === "ACTIVE",
          )?.id ?? overviewData.loans?.[0]?.id ?? ""
        );
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load credit information.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(true);
  }, [loadData]);

  useEffect(() => {
    setDestinationId("");
  }, [method, network]);

  async function handleInternalRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");

    if (!selectedLoan) {
      setError("Select an active credit account.");
      return;
    }

    if (
      !internalAmount.trim() ||
      !/^(?:0|[1-9]\d{0,15})(?:\.\d{1,8})?$/.test(internalAmount) ||
      Number(internalAmount) <= 0
    ) {
      setError("Enter a valid positive repayment amount.");
      return;
    }

    if (Number(internalAmount) > Number(selectedLoan.outstanding)) {
      setError("Repayment cannot exceed the outstanding credit balance.");
      return;
    }

    const wallet = overview?.wallets.find(
      (item) => item.asset === selectedLoan.asset,
    );

    if (!wallet || Number(internalAmount) > Number(wallet.balance)) {
      setError("Insufficient balance in your available wallet.");
      return;
    }

    if (
      !window.confirm(
        `Confirm repayment of ${internalAmount} ${selectedLoan.asset} from your available wallet?`,
      )
    ) {
      return;
    }

    setInternalBusy(true);

    try {
      const response = await fetch("/api/loans/repay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loanId: selectedLoan.id,
          amount: internalAmount,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Internal repayment failed.");
      }

      setNotice(data.message ?? "Internal repayment completed.");
      setInternalAmount("");
      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Internal repayment failed.",
      );
    } finally {
      setInternalBusy(false);
    }
  }

  async function handleExternalRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setError("");

    if (!selectedLoan || selectedLoan.status !== "ACTIVE") {
      setError("Select an active credit account.");
      return;
    }

    if (!selectedDestination) {
      setError("Select an available payment destination.");
      return;
    }

    if (
      !paymentAmount.trim() ||
      !/^\d{1,16}(\.\d{1,8})?$/.test(paymentAmount) ||
      Number(paymentAmount) <= 0
    ) {
      setError("Enter a valid positive payment amount.");
      return;
    }

    if (!transactionRef.trim()) {
      setError("Enter your transaction reference.");
      return;
    }

    if (method === "USDT") {
      if (!/^0x[a-fA-F0-9]{64}$/.test(transactionRef.trim())) {
        setError("Enter a valid 0x transaction hash containing 64 hexadecimal characters.");
        return;
      }
    } else if (!/^\d{12}$/.test(transactionRef.trim())) {
      setError("Enter a valid 12-digit UTR number.");
      return;
    }

    if (!proofFile) {
      setError("Upload your payment proof image.");
      return;
    }

    setExternalBusy(true);

    try {
      const formData = new FormData();
      formData.append("file", proofFile);

      const uploadResponse = await fetch("/api/loans/upload-proof", {
        method: "POST",
        body: formData,
      });

      const uploadData = await uploadResponse.json();

      if (!uploadResponse.ok || !uploadData.proofUrl) {
        throw new Error(uploadData.error ?? "Proof upload failed.");
      }

      const payload = {
        loanId: selectedLoan.id,
        method,
        destinationId: selectedDestination.id,
        network: method === "USDT" ? network : "",
        paymentAmount,
        transactionRef: transactionRef.trim(),
        payerReference: payerReference.trim(),
        proofUrl: uploadData.proofUrl,
      };

      const response = await fetch("/api/loans/external/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "External repayment submission failed.");
      }

      setNotice(
        data.message ??
          "Repayment submitted. Your credit balance will update after admin verification.",
      );

      setPaymentAmount("");
      setTransactionRef("");
      setPayerReference("");
      setProofFile(null);

      const fileInput = document.getElementById(
        "loan-proof-file",
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      await loadData(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "External repayment failed.",
      );
    } finally {
      setExternalBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="loan-workspace min-h-screen px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-7xl animate-pulse rounded-3xl bg-slate-100 p-10 dark:bg-slate-900">
          <div className="h-8 w-48 rounded bg-slate-200 dark:bg-slate-700" />
          <div className="mt-5 h-24 rounded-2xl bg-slate-200 dark:bg-slate-700" />
          <div className="mt-5 h-40 rounded-2xl bg-slate-200 dark:bg-slate-700" />
        </div>
      </main>
    );
  }

  // An administrator-approved CreditActivation is a credit account even
  // when no separate loan record exists for the member.
  const activatedCreditAccountCount = creditWallet.activation ? 1 : 0;

  const totalCreditAccounts =
    (overview?.summary.totalLoans ?? 0) + activatedCreditAccountCount;
  const activeCreditAccounts =
    (overview?.summary.activeLoans ?? 0) + activatedCreditAccountCount;
  const closedCreditAccounts = overview?.summary.closedLoans ?? 0;

  const totalOutstanding = overview
    ? ASSETS.map((asset) => ({
        asset,
        amount: overview.summary.outstandingByAsset[asset] ?? "0",
      })).filter((item) => Number(item.amount) > 0)
    : [];

  return (
    <main className="loan-workspace min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="loan-hero rounded-3xl bg-gradient-to-br from-orange-700 via-orange-600 to-amber-400 dark:from-purple-950 dark:via-purple-900 dark:to-fuchsia-950 p-7 text-white shadow-xl sm:p-9">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.2em] text-orange-100 dark:text-purple-200">
                DIGITAL WORLD CREDIT
              </p>
              <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">
                My Credit
              </h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-orange-50 dark:text-purple-100">
                Manage your credit account, view outstanding balances, make repayments
                and follow payment verification.
              </p>
              {overview?.member.name && (
                <p className="mt-4 text-sm font-semibold text-orange-100 dark:text-purple-200">
                  Member: {overview.member.name}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void loadData(false)}
              disabled={refreshing}
              className="rounded-xl border border-white/30 px-4 py-2 text-sm font-bold transition hover:bg-white/10 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-medium text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
          >
            {notice}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: "Total Credit Accounts",
              value: totalCreditAccounts,
              detail: "All allotted credit accounts",
            },
            {
              label: "Active Credit Accounts",
              value: activeCreditAccounts,
              detail: "Currently open",
            },
            {
              label: "Closed Credit Accounts",
              value: closedCreditAccounts,
              detail: "Fully repaid",
            },
          ].map((item) => (
            <article
              key={item.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                {item.label}
              </p>
              <p className="mt-2 text-3xl font-extrabold text-slate-950 dark:text-white">
                {item.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {item.detail}
              </p>
            </article>
          ))}
        </section>

        <section>
          <SectionTitle
            title="My Credit Wallet"
            description="Your administrator-managed credit balance and activation fee history. This wallet is separate from other reward and payment balances."
          />

          {creditWalletError && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {creditWalletError}
            </div>
          )}

          <article className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-6 shadow-sm dark:border-purple-900 dark:from-purple-950/50 dark:to-slate-900">
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
              Available Credit Balance
            </p>
            <p
              className={`mt-3 break-all text-3xl font-extrabold sm:text-4xl ${
                Number(creditWallet.balance) < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-950 dark:text-white"
              }`}
            >
              ₹{money(creditWallet.balance)}
            </p>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              {creditWallet.updatedAt
                ? `Last updated ${dateLabel(creditWallet.updatedAt)}`
                : "No credit wallet activity yet."}
            </p>
            {Number(creditWallet.balance) < 0 && (
              <p className="mt-4 rounded-xl border border-rose-200 bg-rose-100/70 p-3 text-sm font-semibold text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
                Your credit wallet has a negative balance. This reflects the
                membership activation fee charged by the administrator.
              </p>
            )}
          </article>

          <div className="mt-5">
            <SectionTitle
              title="Credit Wallet Transaction History"
              description="View credit wallet deductions and balance changes."
            />

            {creditWallet.transactions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                No credit wallet transactions recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="min-w-[850px] w-full text-left text-sm">
                  <thead className="bg-orange-50 text-xs uppercase text-slate-600 dark:bg-purple-950/50 dark:text-slate-300">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Transaction</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Balance Before</th>
                      <th className="px-4 py-3">Balance After</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {creditWallet.transactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                          {dateLabel(transaction.createdAt)}
                        </td>
                        <td className="max-w-64 px-4 py-3">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {transaction.type.replaceAll("_", " ")}
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            {transaction.description}
                          </p>
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 font-bold ${
                            Number(transaction.amount) < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-700 dark:text-emerald-400"
                          }`}
                        >
                          ₹{money(transaction.amount)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-slate-300">
                          ₹{money(transaction.balanceBefore)}
                        </td>
                        <td
                          className={`whitespace-nowrap px-4 py-3 font-bold ${
                            Number(transaction.balanceAfter) < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-slate-900 dark:text-white"
                          }`}
                        >
                          ₹{money(transaction.balanceAfter)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section>
          <SectionTitle
            title="Outstanding Credit Balances"
            description="Outstanding amount grouped by credit asset."
          />

          {totalOutstanding.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              You currently have no outstanding credit balance.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {totalOutstanding.map((item) => (
                <article
                  key={item.asset}
                  className="rounded-2xl border border-orange-200 dark:border-purple-900 bg-orange-50 dark:bg-purple-950/30 p-5 dark:border-purple-900 dark:bg-purple-950/30"
                >
                  <p className="text-sm font-bold text-orange-800 dark:text-purple-200 dark:text-orange-700 dark:text-purple-300">
                    {item.asset} Outstanding
                  </p>
                  <p className="mt-2 break-all text-2xl font-extrabold text-slate-950 dark:text-white">
                    {money(item.amount, item.asset)}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section>
          <SectionTitle
            title="My Credit Accounts"
            description="Select an active credit account to make a repayment."
          />

          {!overview?.loans.length ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-7 text-center dark:border-slate-800 dark:bg-slate-900">
              <h3 className="font-bold text-slate-900 dark:text-white">
                No credit allotted yet
              </h3>
              <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                Your credit details will appear here when an administrator
                allots credit to your account.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {overview.loans.map((loan) => (
                <article
                  key={loan.id}
                  className={`rounded-2xl border bg-white p-5 shadow-sm dark:bg-slate-900 ${
                    selectedLoanId === loan.id
                      ? "border-orange-400 dark:border-purple-700 ring-2 ring-orange-100 dark:ring-purple-950 dark:border-purple-700 dark:ring-purple-950"
                      : "border-slate-200 dark:border-slate-800"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {loan.asset} Credit
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Allotted {dateLabel(loan.createdAt)}
                      </p>
                    </div>
                    <Status value={loan.status} />
                  </div>

                  <div className="mt-5 grid gap-4 sm:grid-cols-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Original Principal
                      </p>
                      <p className="mt-1 break-all font-bold text-slate-900 dark:text-white">
                        {money(loan.principal, loan.asset)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Outstanding Principal
                      </p>
                      <p className="mt-1 break-all font-extrabold text-orange-700 dark:text-purple-300 dark:text-orange-700 dark:text-purple-300">
                        {money(loan.outstanding, loan.asset)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        External Repayments
                      </p>
                      <p className="mt-1 font-bold text-slate-900 dark:text-white">
                        {loan.repayments.length}
                      </p>
                    </div>
                  </div>

                  {loan.notes && (
                    <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {loan.notes}
                    </p>
                  )}

                  {loan.status === "ACTIVE" &&
                    Number(loan.outstanding) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLoanId(loan.id);
                          setError("");
                        }}
                        className={`mt-4 rounded-xl px-4 py-2 text-sm font-bold ${
                          selectedLoanId === loan.id
                            ? "bg-orange-100 text-orange-800 dark:bg-purple-950 dark:text-purple-300"
                            : "bg-orange-600 dark:bg-purple-700 text-white hover:bg-orange-700 dark:hover:bg-purple-600"
                        }`}
                      >
                        {selectedLoanId === loan.id
                          ? "Selected for repayment"
                          : "Select for repayment"}
                      </button>
                    )}
                </article>
              ))}
            </div>
          )}
        </section>

        {selectedLoan && selectedLoan.status === "ACTIVE" && (
          <section className="grid items-start gap-6 xl:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <SectionTitle
                title="Internal Wallet Repayment"
                description="Repay principal directly from your matching asset wallet."
              />

              <div className="mb-5 rounded-xl bg-slate-50 p-4 dark:bg-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Selected credit account
                </p>
                <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
                  {selectedLoan.asset} —{" "}
                  {money(selectedLoan.outstanding, selectedLoan.asset)} due
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Available wallet:{" "}
                  {money(
                    overview?.wallets.find(
                      (wallet) => wallet.asset === selectedLoan.asset,
                    )?.balance ?? "0",
                    selectedLoan.asset,
                  )}
                </p>
              </div>

              <form onSubmit={handleInternalRepayment} className="space-y-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Credit Repayment Amount ({selectedLoan.asset})
                  </span>
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={internalAmount}
                    onChange={(event) => setInternalAmount(event.target.value)}
                    placeholder="Enter amount"
                    required
                  />
                </label>

                <button
                  type="submit"
                  disabled={internalBusy}
                  className={`${buttonClass} w-full`}
                >
                  {internalBusy ? "Processing..." : "Repay Credit"}
                </button>
              </form>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <SectionTitle
                title="External Payment Repayment"
                description="Pay using QR, UPI or USDT and submit the transaction proof for administrator verification."
              />

              <div className="mb-5 rounded-xl bg-orange-50 p-4 text-sm text-orange-900 dark:bg-purple-950/40 dark:text-purple-200">
                <p className="font-bold">Current conversion rates</p>
                <p className="mt-1">
                  1 USDT = ₹{rates.usdtInr}
                </p>
                {Object.entries(rates.tokens).map(([asset, rate]) => (
                  <p key={asset} className="mt-1">
                    1 {asset} ={" "}
                    {rate.rateInr
                      ? `₹${rate.rateInr}`
                      : "Rate unavailable"}
                    {!rate.conversionEnabled ? " (conversion disabled)" : ""}
                  </p>
                ))}
                <p className="mt-2 text-xs">
                  Your final credit amount is calculated and rate snapshots are
                  saved by the server when you submit.
                </p>
              </div>

              <form onSubmit={handleExternalRepayment} className="space-y-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Payment Method
                  </span>
                  <select
                    className={inputClass}
                    value={method}
                    onChange={(event) =>
                      setMethod(event.target.value as Method)
                    }
                  >
                    <option value="QR">QR Code — INR</option>
                    <option value="UPI">UPI — INR</option>
                    <option value="USDT">USDT — Crypto</option>
                  </select>
                </label>

                {method === "USDT" && (
                  <label className="block">
                    <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Blockchain Network
                    </span>
                    <select
                      className={inputClass}
                      value={network}
                      onChange={(event) => setNetwork(event.target.value)}
                    >
                      <option value="BEP20">BEP20 (BNB Smart Chain)</option>
                      <option value="POLYGON">Polygon</option>
                    </select>
                  </label>
                )}

                <div>
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Payment Destination
                  </span>

                  {!availableDestinations.length ? (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                      No enabled destination is currently configured for this
                      payment method. Please contact an administrator.
                    </div>
                  ) : (
                    <select
                      className={inputClass}
                      value={destinationId}
                      onChange={(event) =>
                        setDestinationId(event.target.value)
                      }
                      required
                    >
                      <option value="">Select destination</option>
                      {availableDestinations.map((destination) => (
                        <option
                          key={destination.id}
                          value={destination.id}
                        >
                          {destination.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {selectedDestination && method === "QR" && (
                  <div className="rounded-xl border border-slate-200 p-4 text-center dark:border-slate-700">
                    <p className="mb-3 text-sm font-bold text-slate-800 dark:text-white">
                      Scan this QR code to pay
                    </p>
                    {selectedDestination.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={selectedDestination.imageUrl}
                        alt="Payment QR code"
                        className="mx-auto max-h-64 w-auto rounded-lg object-contain"
                      />
                    )}
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Verify the payee and amount before paying.
                    </p>
                  </div>
                )}

                {selectedDestination && method === "UPI" && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Payee name
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {selectedDestination.payeeName}
                    </p>
                    <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                      UPI ID
                    </p>
                    <p className="break-all font-bold text-slate-900 dark:text-white">
                      {selectedDestination.upiId}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedDestination.upiId) {
                          void navigator.clipboard.writeText(
                            selectedDestination.upiId,
                          );
                          setNotice("UPI ID copied.");
                        }
                      }}
                      className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                    >
                      Copy UPI ID
                    </button>
                  </div>
                )}

                {selectedDestination && method === "USDT" && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Receiving address ({network})
                    </p>
                    <p className="mt-2 break-all font-mono text-sm font-bold text-slate-900 dark:text-white">
                      {selectedDestination.address}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedDestination.address) {
                          void navigator.clipboard.writeText(
                            selectedDestination.address,
                          );
                          setNotice("Wallet address copied.");
                        }
                      }}
                      className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-600 dark:text-slate-200"
                    >
                      Copy Wallet Address
                    </button>
                    <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-300">
                      Send USDT only on the selected network. Verify the
                      network and address before transferring.
                    </p>
                  </div>
                )}

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Payment Amount ({method === "USDT" ? "USDT" : "INR"})
                  </span>
                  <input
                    className={inputClass}
                    inputMode="decimal"
                    value={paymentAmount}
                    onChange={(event) => setPaymentAmount(event.target.value)}
                    placeholder="Enter amount paid"
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {method === "USDT"
                      ? "Blockchain Transaction Hash"
                      : "12-digit UTR Number"}
                  </span>
                  <input
                    className={inputClass}
                    value={transactionRef}
                    onChange={(event) => setTransactionRef(event.target.value)}
                    placeholder={
                      method === "USDT"
                        ? "0x..."
                        : "Enter 12-digit UTR"
                    }
                    required
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Payer Reference (Optional)
                  </span>
                  <input
                    className={inputClass}
                    value={payerReference}
                    onChange={(event) => setPayerReference(event.target.value)}
                    placeholder="Your payment account or wallet reference"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Payment Proof Image (JPG, PNG, WEBP — max 5 MB)
                  </span>
                  <input
                    id="loan-proof-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={`${inputClass} file:mr-3 file:rounded-lg file:border-0 file:bg-orange-100 file:px-3 file:py-2 file:text-xs file:font-bold dark:file:bg-purple-950 dark:file:text-purple-200 dark:text-purple-200`}
                    onChange={(event) =>
                      setProofFile(event.target.files?.[0] ?? null)
                    }
                    required
                  />
                  {proofFile && (
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Selected: {proofFile.name}
                    </p>
                  )}
                </label>

                <button
                  type="submit"
                  disabled={
                    externalBusy ||
                    !availableDestinations.length ||
                    !selectedDestination
                  }
                  className={`${buttonClass} w-full`}
                >
                  {externalBusy
                    ? "Uploading and submitting..."
                    : "Submit External Repayment"}
                </button>

                <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                  External repayments remain pending until an administrator
                  verifies the transaction. Your outstanding balance is not
                  reduced when you submit proof.
                </p>
              </form>
            </div>
          </section>
        )}

        <section>
          <SectionTitle
            title="External Repayment History"
            description="Track submitted payments and administrator verification."
          />

          {overview?.loans.some((loan) => loan.repayments.length > 0) ? (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="min-w-[850px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Credit Amount</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Admin Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.loans.flatMap((loan) =>
                    loan.repayments.map((repayment) => (
                      <tr key={repayment.id}>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {dateLabel(repayment.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {repayment.method}
                          {repayment.network
                            ? ` / ${repayment.network}`
                            : ""}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {money(
                            repayment.paymentAmount,
                            repayment.paymentCurrency,
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {money(repayment.loanAmount, loan.asset)}
                        </td>
                        <td className="max-w-48 break-all px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                          {repayment.transactionRef}
                        </td>
                        <td className="px-4 py-3">
                          <Status value={repayment.status} />
                        </td>
                        <td className="max-w-48 px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {repayment.adminNote || "—"}
                        </td>
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No external repayment submissions yet.
            </div>
          )}
        </section>

        <section>
          <SectionTitle
            title="Credit Transaction History"
            description="A record of credit allocations and repayments."
          />

          {!overview?.transactions.length ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No credit transactions recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="min-w-[850px] w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Transaction</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Wallet Before</th>
                    <th className="px-4 py-3">Wallet After</th>
                    <th className="px-4 py-3">Outstanding After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.transactions.map((transaction) => {
                    const loan = overview.loans.find(
                      (item) => item.id === transaction.loanId,
                    );

                    return (
                      <tr key={transaction.id}>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {dateLabel(transaction.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-900 dark:text-white">
                            {transaction.type.replaceAll("_", " ")}
                          </p>
                          {transaction.note && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {transaction.note}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {money(transaction.amount, loan?.asset ?? "")}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {transaction.walletBalanceBefore ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                          {transaction.walletBalanceAfter ?? "—"}
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {money(
                            transaction.outstandingAfter,
                            loan?.asset ?? "",
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/30">
          <h2 className="font-bold text-amber-950 dark:text-amber-200">
            Important Credit Account Rules
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-amber-900 dark:text-amber-300">
            <li>
              Credit balances are separate from earned rewards and other wallet
              balances.
            </li>
            <li>
              Internal repayments debit the matching wallet immediately
              after server verification.
            </li>
            <li>
              External repayments reduce outstanding principal only after
              administrator approval.
            </li>
            <li>
              Credit withdrawals and member-initiated external disbursements are
              not available.
            </li>
          </ul>
        </section>
      </div>
    </main>
  );
}
