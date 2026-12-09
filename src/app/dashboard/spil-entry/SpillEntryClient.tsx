"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ArrowDownToLine, Wallet, Clock3 } from "lucide-react";

type Transaction = {
  id: string; amount: string; description: string; createdAt: string;
  milestone: string; component: string;
};
type WalletData = { balance: string; transactions: Transaction[] };

export default function SpillEntryClient() {
  const [data, setData] = useState<WalletData>({ balance: "0", transactions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadWallet = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/dashboard/spil-entry", { method: "GET", cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load wallet.");
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadWallet(); }, [loadWallet]);
  const amount = Number(data.balance || 0);

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Spill Entry</h1>
          <p className="mt-1 text-sm text-muted-foreground">Your binary milestone Spill Entry reward credits.</p>
        </div>
        <button onClick={loadWallet} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50">
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">Spill Entry Credits</div>
            <Wallet className="text-muted-foreground" size={21} />
          </div>
          <div className="mt-4 text-3xl font-bold tabular-nums">{loading ? "Loading..." : `${amount.toFixed(2)} USDT`}</div>
          <p className="mt-2 text-xs text-muted-foreground">Total credits from Monitor, Teacher and Principal milestones.</p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="text-sm text-muted-foreground">Reward Transactions</div>
            <ArrowDownToLine className="text-muted-foreground" size={21} />
          </div>
          <div className="mt-4 text-3xl font-bold tabular-nums">{loading ? "..." : data.transactions.length}</div>
          <p className="mt-2 text-xs text-muted-foreground">Latest 100 Spill Entry reward credits.</p>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-600">{error}<button onClick={loadWallet} className="ml-2 font-semibold underline">Try again</button></div>}

      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="border-b p-5">
          <h2 className="font-semibold">Spill Entry History</h2>
          <p className="mt-1 text-sm text-muted-foreground">Your milestone-based Spill Entry credits.</p>
        </div>
        {loading ? <div className="p-8 text-center text-sm text-muted-foreground">Loading transactions...</div>
        : data.transactions.length === 0 ? (
          <div className="p-10 text-center">
            <Clock3 className="mx-auto mb-3 text-muted-foreground" size={30} />
            <p className="font-medium">No Spill Entry credits yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Eligible milestone credits will appear here.</p>
          </div>
        ) : (
          <div className="divide-y">
            {data.transactions.map((transaction) => (
              <div key={transaction.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{transaction.milestone.replaceAll("_", " ")} Milestone</p>
                  <p className="mt-1 text-xs text-muted-foreground">{transaction.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(transaction.createdAt).toLocaleString()}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-semibold tabular-nums text-green-600">+{Number(transaction.amount).toFixed(2)} USDT</p>
                  <p className="mt-1 text-xs text-muted-foreground">Credited</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}