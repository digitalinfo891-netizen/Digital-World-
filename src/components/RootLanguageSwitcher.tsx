"use client";

import { usePathname, useRouter } from "next/navigation";

const locales = ["en", "gu", "hi", "mr", "pa", "te", "ta"] as const;

const languages = [
  { code: "en", name: "English" },
  { code: "gu", name: "Gujarati" },
  { code: "hi", name: "Hindi" },
  { code: "mr", name: "Marathi" },
  { code: "pa", name: "Punjabi" },
  { code: "te", name: "Telugu" },
  { code: "ta", name: "Tamil" },
] as const;

export default function RootLanguageSwitcher() {
  const pathname = usePathname();
  const router = useRouter();
  const segments = pathname.split("/");
  const currentLocale = locales.includes(segments[1] as (typeof locales)[number]) ? segments[1] : "en";

  function handleLanguageChange(locale: string) {
    const newPath = locales.includes(segments[1] as (typeof locales)[number])
      ? "/" + [locale, ...segments.slice(2)].filter(Boolean).join("/")
      : "/" + [locale, ...segments.slice(1)].filter(Boolean).join("/");
    const suffix = `${window.location.search}${window.location.hash}`;
    router.push(`${newPath}${suffix}`);
  }

  return (
    <select
      aria-label="Select language"
      value={currentLocale}
      onChange={(event) => handleLanguageChange(event.target.value)}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
    >
      {languages.map((language) => (
        <option key={language.code} value={language.code}>
          {language.name}
        </option>
      ))}
    </select>
  );
}
