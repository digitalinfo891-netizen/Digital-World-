"use client";

export default function RootLanguageSwitcher() {
  return (
    <select
      aria-label="Select language"
      defaultValue="en"
      onChange={(event) => {
        const locale = event.target.value;
        window.location.assign(`/${locale}`);
      }}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
    >
      <option value="en">English</option>
      <option value="gu">ગુજરાતી</option>
      <option value="hi">हिन्दी</option>
    </select>
  );
}