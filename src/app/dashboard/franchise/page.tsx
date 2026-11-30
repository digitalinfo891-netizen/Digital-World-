const cardClass = "rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:bg-slate-900 dark:border-slate-700";

const sections = [
  ["01", "Franchise Opportunities", "Explore future opportunities to join the Digital World franchise network.", "Programme details pending"],
  ["02", "Benefits & Support", "Franchise benefits, training and operational support will be published here.", "Details being prepared"],
  ["03", "Eligibility & Requirements", "Official eligibility, investment requirements and documentation will be published here.", "Requirements pending"],
  ["04", "Application & Approval", "Submit and track an application when the official registration system is available.", "Applications not yet open"],
];

export default function FranchisePage() {
  return (
    <main className="min-h-screen w-full px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-900 p-7 text-white shadow-xl sm:p-10">
          <span className="rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold tracking-wider text-blue-100">DIGITAL WORLD PARTNER NETWORK</span>
          <h1 className="mt-5 text-3xl font-extrabold sm:text-4xl lg:text-5xl">Franchise Programme</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-blue-100 sm:text-base">Discover opportunities to grow with Digital World through a future franchise and business partner network.</p>
          <div className="mt-7"><span className="inline-flex rounded-xl bg-amber-400/15 px-4 py-3 text-sm font-bold text-amber-200 ring-1 ring-amber-300/30">Franchise applications coming soon</span></div>
        </header>

        <section>
          <h2 className="mb-1 text-xl font-extrabold text-slate-900 dark:text-slate-100 ">Franchise Information Centre</h2>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-300 ">Access programme information and future application services.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {sections.map(([number, title, description, status]) => (
              <article key={number} className={cardClass}>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-extrabold tracking-widest text-blue-600 dark:text-blue-400">{number}</span>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-[10px] font-bold text-amber-800 bg-amber-100 text-amber-900">{status}</span>
                </div>
                <h3 className="mt-5 text-lg font-extrabold text-slate-900 dark:text-slate-100 ">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300 ">{description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className={cardClass}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 ">My Franchise Applications</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 ">Application tracking will become available when the franchise registration system is launched.</p>
            </div>
            <span className="w-fit rounded-full bg-slate-100 px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 dark:bg-slate-800 ">Not configured</span>
          </div>
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 dark:border-slate-600 dark:bg-slate-800 text-center border-slate-300 bg-slate-50">
            <p className="font-bold text-slate-800 dark:text-slate-100 ">No application records available</p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400 ">Submitted applications and official review status will appear here after the application system is enabled.</p>
          </div>
        </section>

        <section className="rounded-2xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-800 dark:bg-blue-950/40">
          <h2 className="font-extrabold text-blue-950 dark:text-blue-100 ">Programme Information</h2>
          <p className="mt-2 text-sm leading-6 text-blue-900 dark:text-blue-200 ">Official franchise terms, investment amounts, eligibility criteria, territory availability and application procedures will be published here after they are finalised.</p>
        </section>
      </div>
    </main>
  );
}



