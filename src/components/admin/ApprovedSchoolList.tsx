"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type ApprovedSchool = { id: string; pinCode: string; schoolName: string; schoolAddress: string | null; contactName: string | null; contactPhone: string | null; contactEmail: string | null; createdAt: string; };

export default function ApprovedSchoolList() {
  const [schools, setSchools] = useState<ApprovedSchool[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSchools = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/schools/approved", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) { setError(data.error ?? "Unable to load approved schools."); return; }
      setSchools(data.schools ?? []);
    } catch { setError("Could not contact the server. Please try again."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadSchools(); }, [loadSchools]);

  const filteredSchools = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return schools;
    return schools.filter((school) => [school.schoolName, school.pinCode, school.schoolAddress, school.contactName, school.contactPhone, school.contactEmail].some((value) => value?.toLowerCase().includes(term)));
  }, [schools, search]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold text-slate-900 dark:text-white">Approved Schools</h2><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">View and search all schools approved by the administration.</p></div><button type="button" onClick={() => void loadSchools()} disabled={loading} className="rounded-xl border border-orange-300 px-4 py-2 text-sm font-semibold text-orange-800 hover:bg-orange-50 disabled:opacity-50 dark:border-purple-500 dark:text-purple-200 dark:hover:bg-purple-950">{loading ? "Refreshing..." : "Refresh"}</button></div>
      <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl border border-orange-200 bg-orange-50 p-4 dark:border-purple-800 dark:bg-purple-950/40"><p className="text-sm text-slate-600 dark:text-slate-300">Total approved schools</p><p className="mt-1 text-3xl font-bold text-orange-700 dark:text-purple-200">{schools.length}</p></div><div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-pink-900 dark:bg-pink-950/30"><p className="text-sm text-slate-600 dark:text-slate-300">Schools matching search</p><p className="mt-1 text-3xl font-bold text-amber-700 dark:text-pink-200">{filteredSchools.length}</p></div></div>
      <div><label htmlFor="approved-school-search" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-200">Search approved schools</label><input id="approved-school-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by school name, PIN code, address, contact, phone or email..." className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:focus:border-purple-400 dark:focus:ring-purple-950" /></div>
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
      {loading ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800">Loading approved schools...</div> : error ? null : filteredSchools.length === 0 ? <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-800"><h3 className="text-lg font-bold text-slate-900 dark:text-white">{schools.length === 0 ? "No approved schools yet" : "No matching schools found"}</h3><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{schools.length === 0 ? "Approved schools will appear here after an admin approves a request." : "Try another school name, PIN code or contact detail."}</p></div> : <div className="grid gap-4 lg:grid-cols-2">{filteredSchools.map((school) => <article key={school.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-800"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold text-slate-900 dark:text-white">{school.schoolName}</h3><p className="mt-1 text-sm font-semibold text-orange-700 dark:text-purple-200">PIN code: {school.pinCode}</p></div><span className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800 dark:bg-green-950 dark:text-green-200">APPROVED</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2"><div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-slate-500">Address</dt><dd className="mt-1 whitespace-pre-wrap text-slate-900 dark:text-slate-100">{school.schoolAddress || "Not provided"}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Contact person</dt><dd className="mt-1 text-slate-900 dark:text-slate-100">{school.contactName || "Not provided"}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Phone</dt><dd className="mt-1 break-all text-slate-900 dark:text-slate-100">{school.contactPhone || "Not provided"}</dd></div><div className="sm:col-span-2"><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd className="mt-1 break-all text-slate-900 dark:text-slate-100">{school.contactEmail || "Not provided"}</dd></div></dl><p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">Approved record created: {new Date(school.createdAt).toLocaleDateString()}</p></article>)}</div>}
    </section>
  );
}