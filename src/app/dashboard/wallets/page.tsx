export const instant = false;
import { requireUser } from "@/lib/auth";

const wallets = [
  ["Reward Points", "Existing reward ledger balance will be connected here."],
  ["SMO Token", "Simulation-only records; not a transferable token balance."],
  ["SST Token", "Simulation-only records; not a transferable token balance."],
  ["SMM Token", "Simulation-only records; not a transferable token balance."],
  ["Upgrade Wallet", "Not configured; no separate ledger exists."],
  ["USDT Wallet", "Existing USDT wallet information will be connected here."],
  ["AI Wallet", "Not configured; no separate ledger exists."],
] as const;

export default async function WalletsPage() {
  await requireUser();
  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-900 p-8 text-white shadow-xl">
          <p className="text-xs font-bold tracking-widest text-blue-200">DIGITAL WORLD ACCOUNTS</p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">My Wallets</h1>
          <p className="mt-3 text-sm text-blue-100">Your wallet information and account overview.</p>
        </header>
        <section>
          <h2 className="mb-4 text-xl font-extrabold text-slate-900 dark:text-white">Wallet Overview</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {wallets.map(([name, description]) => (
              <article key={name} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{name}</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>
                <span className="mt-4 inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">Read only</span>
              </article>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/30">
          <h2 className="font-bold text-amber-950 dark:text-amber-200">Restricted operations</h2>
          <p className="mt-2 text-sm leading-6 text-amber-900 dark:text-amber-300">Transfers, conversions, token credits, withdrawals and cash redemption are disabled. SMO, SST and SMM are simulation-only. No financial operations are performed on this page.</p>
        </section>
      </div>
    </main>
  );
}

