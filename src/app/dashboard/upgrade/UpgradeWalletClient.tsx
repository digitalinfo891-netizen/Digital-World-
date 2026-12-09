"use client";

import { useEffect, useState } from "react";

type Transaction = {
  id: string;
  type: string;
  amount: string;
  balanceBefore: string;
  balanceAfter: string;
  description: string;
  createdAt: string;
};

type WalletData = {
  asset: string;
  balance: string;
  transactions: Transaction[];
};

export default function UpgradeWalletClient() {
  const [data, setData] = useState<WalletData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/upgrade", { cache: "no-store" })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Unable to load Upgrade Wallet.");
        return body as WalletData;
      })
      .then((body) => { if (active) setData(body); })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Unable to load Upgrade Wallet.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="rounded-3xl border border-violet-200 bg-gradient-to-br from-white via-violet-50 to-indigo-100 p-8 text-slate-900 shadow-sm dark:border-slate-700 dark:from-slate-950 dark:via-violet-950 dark:to-indigo-950 dark:text-white">
          <p className="text-xs font-bold tracking-widest text-violet-700 dark:text-violet-200">DIGITAL WORLD REWARDS</p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">Upgrade Wallet</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-violet-100">USDT credits earned from eligible milestone achievements.</p>
        </header>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Available Upgrade Balance</p>
          {loading ? <p className="mt-3 text-3xl font-extrabold">Loadingâ€¦</p> :
            error ? <p role="alert" className="mt-3 text-sm text-red-600">{error}</p> :
            <p className="mt-3 text-4xl font-extrabold text-violet-700 dark:text-violet-300">{data?.balance ?? "0.00000000"} <span className="text-lg">USDT</span></p>}
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">This wallet is separate from your withdrawable USDT and Loan Wallet. Transfers and withdrawals are not enabled.</p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-5 dark:border-slate-700">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Transaction History</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Latest 100 wallet entries.</p>
          </div>
          {loading ? <p className="p-6 text-sm text-slate-500">Loading transactionsâ€¦</p> :
            error ? <p className="p-6 text-sm text-red-600">{error}</p> :
            !data?.transactions.length ? <p className="p-6 text-sm text-slate-500 dark:text-slate-400">No Upgrade Wallet credits yet. Eligible milestone rewards will appear here.</p> :
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <tr><th className="px-5 py-3">Date</th><th className="px-5 py-3">Description</th><th className="px-5 py-3">Amount</th><th className="px-5 py-3">Balance after</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.transactions.map((item) => (
                    <tr key={item.id}>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-600 dark:text-slate-300">{new Date(item.createdAt).toLocaleString()}</td>
                      <td className="px-5 py-4 font-medium text-slate-900 dark:text-white">{item.description}</td>
                      <td className="whitespace-nowrap px-5 py-4 font-semibold text-emerald-600">+{item.amount} USDT</td>
                      <td className="whitespace-nowrap px-5 py-4 text-slate-700 dark:text-slate-200">{item.balanceAfter} USDT</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>}
        </section>
      </div>
    </main>
  );
}