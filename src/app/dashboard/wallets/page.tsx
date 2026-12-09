export const instant = false;
import Link from "next/link";
import { requireUser } from "@/lib/auth";

const sections = [
  ["My Wallets", "Wallet accounts and balances", "/dashboard/wallets"],
  ["Reward", "Reward points and redemption", "/dashboard/rewards"],
  ["Tour", "Tour information and activities", null],
  ["Upgrade", "Upgrade wallet balance and milestone credits", "/dashboard/upgrade"],
  ["AI Community", "AI community access", null],
  ["Spil Entry", "SPIL entry information", null],
  ["Loan", "Loan dashboard and information", "/dashboard/loan"],
  ["Activation", "Account activation information", null],
 ] as const;

export default async function WalletsPage() {
  await requireUser();
  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="rounded-3xl border border-blue-200 bg-gradient-to-br from-white via-blue-50 to-indigo-100 p-8 text-slate-900 shadow-sm dark:border-slate-700 dark:from-slate-950 dark:via-indigo-950 dark:to-blue-950 dark:text-white">
          <p className="text-xs font-bold tracking-widest text-blue-700 dark:text-blue-200">DIGITAL WORLD ACCOUNTS</p>
          <h1 className="mt-3 text-3xl font-extrabold sm:text-4xl">Wallet Overview</h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-blue-100">Access all wallet-related sections from one place.</p>
        </header>
        <section>
          <h2 className="mb-5 text-xl font-extrabold text-slate-900 dark:text-white">Wallet Sections</h2>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {sections.map(([name, description, href]) => {
              const card = <div className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-700"><div className="flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 font-bold text-blue-700 dark:bg-slate-800 dark:text-blue-300">{name.slice(0,2).toUpperCase()}</span><span className={href ? "text-xs font-semibold text-emerald-600 dark:text-emerald-400" : "text-xs font-semibold text-amber-600 dark:text-amber-400"}>{href ? "Available" : "Coming soon"}</span></div><h3 className="mt-5 text-lg font-bold text-slate-900 dark:text-white">{name}</h3><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p><p className="mt-5 text-sm font-bold text-blue-700 dark:text-blue-300">{href ? "Open section" : "Not available yet"}</p></div>;
              return href ? <Link key={name} href={href} className="block h-full">{card}</Link> : <article key={name}>{card}</article>;
            })}
          </div>
        </section>
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-800 dark:bg-amber-950/30"><h2 className="font-bold text-amber-950 dark:text-amber-200">Restricted operations</h2><p className="mt-2 text-sm leading-6 text-amber-900 dark:text-amber-300">Transfers, conversions, token credits, withdrawals and cash redemption remain disabled. SMO, SST and SMM are simulation-only. This overview does not perform financial operations.</p></section>
      </div>
    </main>
  );
}
