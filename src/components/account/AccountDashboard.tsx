"use client";
import { useEffect, useState } from "react";
import BankDetailsSection from "./BankDetailsSection";
type Profile = { id: string; name: string; email: string | null; countryCode: string | null; phoneE164: string | null; postalCode: string | null; referralCode: string | null; role: string; createdAt: string; emailVerified: string | null };
type ReferralMember = { id: string; name: string; createdAt: string };
type Props = { profile: Profile; referralCode: string | null; referralUrl: string; totalReferrals: number; referrals: ReferralMember[]; totalMembers: number; leftTotal: number; rightTotal: number };
export default function AccountDashboard({ profile: initialProfile, referralCode, referralUrl, totalReferrals, referrals, totalMembers, leftTotal, rightTotal }: Props) {
const [name, setName] = useState(initialProfile.name);
const [postalCode, setPostalCode] = useState(initialProfile.postalCode ?? "");
const [message, setMessage] = useState("");
const [error, setError] = useState("");
const [saving, setSaving] = useState(false);
const [wallet, setWallet] = useState("");
const [walletLoading, setWalletLoading] = useState(true);
const [walletSaving, setWalletSaving] = useState(false);
const [copyMessage, setCopyMessage] = useState("");
async function copyReferralLink() { try { await navigator.clipboard.writeText(`${window.location.origin}${referralUrl}`); setCopyMessage("Referral link copied."); } catch { setCopyMessage("Copy failed. Copy the link manually."); } }
useEffect(() => { let active = true; fetch("/api/dashboard/rewards/usdt/wallet").then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error || "Unable to load wallet."); if (active) setWallet(d.wallet?.address ?? ""); }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Unable to load wallet."); }).finally(() => { if (active) setWalletLoading(false); }); return () => { active = false; }; }, []);
async function saveWallet(e: React.FormEvent<HTMLFormElement>) {
e.preventDefault(); setWalletSaving(true); setMessage(""); setError("");
try { const r = await fetch("/api/dashboard/rewards/usdt/wallet", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ address: wallet.trim() }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "Wallet save failed."); setWallet(d.wallet.address); setMessage("BEP20 wallet saved successfully."); } catch (e) { setError(e instanceof Error ? e.message : "Unable to save wallet."); } finally { setWalletSaving(false); }
}
async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
e.preventDefault(); setSaving(true); setMessage(""); setError("");
try { const r = await fetch("/api/account/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, postalCode }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || "Update failed"); setMessage("Profile updated successfully."); } catch (e) { setError(e instanceof Error ? e.message : "Update failed"); } finally { setSaving(false); }
}
return <main className="mx-auto max-w-7xl space-y-6 p-6">
<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
<h2 className="text-xl font-bold text-slate-900 dark:text-white">Referral and Network Overview</h2>
<div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
<div className="rounded-xl bg-blue-50 p-5 dark:bg-slate-900"><p>Direct Referrals</p><p className="mt-2 text-3xl font-extrabold">{totalReferrals}</p></div>
<div className="rounded-xl bg-violet-50 p-5 dark:bg-slate-900"><p>Total Network Members</p><p className="mt-2 text-3xl font-extrabold">{totalMembers}</p></div>
<div className="rounded-xl bg-emerald-50 p-5 dark:bg-slate-900"><p>Left Members</p><p className="mt-2 text-3xl font-extrabold">{leftTotal}</p></div>
<div className="rounded-xl bg-amber-50 p-5 dark:bg-slate-900"><p>Right Members</p><p className="mt-2 text-3xl font-extrabold">{rightTotal}</p></div>
</div>
<div className="mt-6 rounded-xl border border-slate-200 p-5 dark:border-slate-700"><h3 className="font-bold">Your Referral Code</h3>
<p className="mt-2 break-all text-lg font-extrabold">{referralCode ?? "Not available"}</p>
<label className="mt-4 block text-sm font-semibold">Referral link<input readOnly value={referralUrl} className="mt-2 w-full rounded-lg border bg-slate-50 p-3 text-sm dark:bg-slate-900"/></label>
<button type="button" onClick={copyReferralLink} disabled={!referralCode} className="mt-3 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Copy Referral Link</button>
{copyMessage && <p className="mt-2 text-sm text-green-600">{copyMessage}</p>}</div>
<div className="mt-6"><h3 className="font-bold">Recent Direct Referrals</h3>
{referrals.length === 0 ? <p className="mt-3 text-sm text-slate-500">No direct referrals yet.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">Member</th><th className="p-3">Joined</th></tr></thead><tbody>{referrals.map(member => <tr key={member.id} className="border-t dark:border-slate-700"><td className="p-3">{member.name}</td><td className="p-3">{new Date(member.createdAt).toLocaleDateString()}</td></tr>)}</tbody></table></div>}</div>
</section>
<section className="rounded-3xl bg-gradient-to-br from-blue-600 to-violet-700 p-8 text-white"><h1 className="text-3xl font-extrabold">My Account</h1><p className="mt-2 text-blue-100">Manage your Digital World profile and settings.</p></section>
<section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800"><h2 className="text-xl font-bold text-slate-900 dark:text-white">Personal Profile</h2>
{message && <p className="mt-3 text-green-600">{message}</p>}{error && <p className="mt-3 text-red-600">{error}</p>}
<form onSubmit={saveProfile} className="mt-5 grid gap-4 sm:grid-cols-2">
<label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Full name<input className="mt-2 w-full rounded-xl border p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" value={name} onChange={e => setName(e.target.value)} required minLength={2} maxLength={80}/></label>
<label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Email<input className="mt-2 w-full rounded-xl border p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" value={initialProfile.email ?? ""} readOnly/></label>
<label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Phone<input className="mt-2 w-full rounded-xl border p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" value={`${initialProfile.countryCode ?? ""} ${initialProfile.phoneE164 ?? ""}`} readOnly/></label>
<label className="text-sm font-semibold text-slate-700 dark:text-slate-200">Postal code<input className="mt-2 w-full rounded-xl border p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" value={postalCode} onChange={e => setPostalCode(e.target.value)} required minLength={2} maxLength={16}/></label>
<div className="sm:col-span-2"><button disabled={saving} className="rounded-xl bg-blue-700 px-6 py-3 font-bold text-white disabled:opacity-50">{saving ? "Saving..." : "Save Profile"}</button></div></form></section><section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
<h2 className="text-xl font-bold text-slate-900 dark:text-white">USDT Wallet Address</h2>
<p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Add or update your BEP20 wallet address.</p>
<form onSubmit={saveWallet} className="mt-5">
<label className="text-sm font-semibold text-slate-700 dark:text-slate-200">BEP20 wallet address
<input className="mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white" value={wallet} onChange={e => setWallet(e.target.value)} placeholder="0x..." pattern="^0x[a-fA-F0-9]{40}$" title="Enter a valid 42-character BEP20 address" required disabled={walletLoading}/>
</label>
<p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Verify the address and network carefully before saving. Transactions sent to an incorrect address may not be recoverable.</p>
<button disabled={walletLoading || walletSaving} className="mt-5 rounded-xl bg-indigo-700 px-6 py-3 font-bold text-white disabled:opacity-50">{walletLoading ? "Loading wallet..." : walletSaving ? "Saving..." : "Save Wallet Address"}</button>
</form>
</section>

<BankDetailsSection />

</main>;
}


