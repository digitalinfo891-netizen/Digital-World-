"use client";

import { useCallback, useEffect, useState } from "react";

type Overview = {
  updatedAt: string;
  credit: {
    balanceInr: string; creditedInr: string; debitedInr: string;
    loanUsdtEquivalent: string; pendingLoanUsdtEquivalent: string;
    pendingLoanCount: number; pendingRepayments: Record<string, string>;
    unvaluedAssets: Record<string, string>; pendingUnvaluedAssets: Record<string, string>;
  };
  reward: { grossUsdt: string; reservedUsdt: string; availableUsdt: string; pendingWithdrawals: number };
  upgrade: { balance: string };
  spillEntry: { balanceUsdt: string };
  tour: { configured: boolean; balance: string | null };
  activation: { count: number; feesByCurrency: { currency: string; amount: string }[]; note: string };
};

const money = (value: string | null | undefined, currency: string) =>
  value == null ? "â€”" : `${currency} ${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`;

function Stat({ label, value, tone = "normal" }: { label: string; value: string; tone?: "normal" | "debit" | "credit" | "pending" }) {
  const color = tone === "debit" ? "text-rose-600 dark:!text-rose-300" :
    tone === "credit" ? "text-emerald-600 dark:!text-emerald-300" :
    tone === "pending" ? "text-amber-600 dark:!text-amber-300" : "text-slate-900 dark:!text-white";
  return <div className="flex items-center justify-between gap-3 border-t border-slate-200 py-2.5 first:border-0 dark:!border-slate-600">
    <span className="text-sm text-slate-600 dark:!text-slate-200">{label}</span>
    <strong className={`text-right text-sm tabular-nums ${color}`}>{value}</strong>
  </div>;
}

function WalletCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:!border-slate-600 dark:!bg-slate-900">
    <div className="mb-3">
      <h3 className="text-lg font-bold text-slate-900 dark:!text-white">{title}</h3>
      <p className="text-xs text-slate-500 dark:!text-slate-300">{subtitle}</p>
    </div>
    {children}
  </section>;
}

export default function AdminWalletOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/wallet-overview", { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load wallet overview.");
      setData(payload);
      setUpdatedAt(payload.updatedAt);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load wallet overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:!text-white">Wallet Overview</h2>
        <p className="text-sm text-slate-600 dark:!text-slate-200">All members - live balance refresh every 15 seconds</p>
        {updatedAt && <p className="mt-1 text-xs text-slate-500">Last updated: {new Date(updatedAt).toLocaleString()}</p>}
      </div>
      <button type="button" onClick={() => void refresh()} disabled={loading}
        className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:!text-white dark:hover:bg-slate-800">
        {loading ? "Refreshing..." : "Refresh now"}
      </button>
    </div>

    {error && <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">{error}</div>}
    {loading && !data ? <div className="rounded-xl border border-slate-200 p-6 text-sm text-slate-500 dark:!border-slate-600">Loading wallet balances...</div> :
      data && <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <WalletCard title="Credit Wallet" subtitle="Credit balance and loan-backed credit are kept separate">
          <Stat label="Credit Wallet Balance" value={money(data.credit.balanceInr, "\u20B9")} />
          <Stat label="Credited" value={money(data.credit.creditedInr, "\u20B9")} tone="credit" />
          <Stat label="Debited" value={money(data.credit.debitedInr, "\u20B9")} tone="debit" />
          <Stat label="Loan-backed Credit (USDT equivalent)" value={money(data.credit.loanUsdtEquivalent, "USDT")} />
          <Stat label="Credit Pending (Loan)" value={money(data.credit.pendingLoanUsdtEquivalent, "USDT")} tone="pending" />
          <Stat label="Pending loan disbursements" value={String(data.credit.pendingLoanCount)} tone="pending" />
          {Object.entries(data.credit.pendingRepayments).map(([currency, amount]) =>
            <Stat key={currency} label={`Repayments awaiting review (${currency})`} value={money(amount, currency)} tone="pending" />)}
          {Object.entries(data.credit.unvaluedAssets).map(([asset, amount]) =>
            <Stat key={asset} label={`Unvalued loan asset (${asset})`} value={amount} tone="pending" />)}
          {Object.entries(data.credit.pendingUnvaluedAssets).map(([asset, amount]) =>
            <Stat key={`pending-${asset}`} label={`Pending loan asset (${asset})`} value={amount} tone="pending" />)}
        </WalletCard>

        <WalletCard title="Reward Wallet" subtitle="USDT only Â· withdrawal reservations deducted">
          <Stat label="Gross ledger balance" value={money(data.reward.grossUsdt, "USDT")} />
          <Stat label="Debit Pending (withdrawals)" value={money(data.reward.reservedUsdt, "USDT")} tone="debit" />
          <Stat label="Available Balance" value={money(data.reward.availableUsdt, "USDT")} tone="credit" />
          <Stat label="Pending withdrawals" value={String(data.reward.pendingWithdrawals)} tone="pending" />
        </WalletCard>

        <WalletCard title="Upgrade Wallet" subtitle="Current available wallet balance">
          <Stat label="Available Balance" value={money(data.upgrade.balance, "USDT")} tone="credit" />
        </WalletCard>

        <WalletCard title="Spill Entry Wallet" subtitle="USDT milestone spill entries">
          <Stat label="Available Balance" value={money(data.spillEntry.balanceUsdt, "USDT")} tone="credit" />
        </WalletCard>

        <WalletCard title="Tour Wallet" subtitle="No wallet balance source is configured">
          <Stat label="Status" value="Not configured" tone="pending" />
        </WalletCard>

        <WalletCard title="Activation Wallet" subtitle="Activation fees are informational, not an additional wallet balance">
          <Stat label="Activated members" value={data.activation.count.toLocaleString("en-IN")} />
          {data.activation.feesByCurrency.map((fee) =>
            <Stat key={fee.currency} label={`Fees recorded (${fee.currency})`} value={money(fee.amount, fee.currency)} tone="debit" />)}
          <p className="mt-3 text-xs text-slate-500 dark:!text-slate-300">{data.activation.note}</p>
        </WalletCard>
      </div>}
  </section>;
}
