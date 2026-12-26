"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

function formatInline(text: string) {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

export default function LocalizedTermsPage() {
  const t = useTranslations("Terms");
  const lines = t("content").split("\n");

  return (
    <main className="dw-terms-page min-h-screen bg-slate-50 px-4 py-10 text-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:px-6">
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-10">
        <Link
          href="/register"
          className="text-sm font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
        >
          ← {t("backToRegister")}
        </Link>

        <div className="mt-8 space-y-3">
          {lines.map((line, index) => {
            const value = line.trim();

            if (!value) return <div key={index} className="h-2" />;

            if (value.startsWith("## ")) {
              return (
                <h2
                  key={index}
                  className="pt-6 text-xl font-bold text-slate-900 dark:text-white"
                >
                  {formatInline(value.slice(3))}
                </h2>
              );
            }

            if (value.startsWith("- ")) {
              return (
                <p
                  key={index}
                  className="pl-5 text-sm leading-7 text-slate-600 dark:text-slate-300"
                >
                  <span className="mr-2">•</span>
                  {formatInline(value.slice(2))}
                </p>
              );
            }

            if (/^\d+\.\s/.test(value)) {
              return (
                <p
                  key={index}
                  className="pl-5 text-sm leading-7 text-slate-600 dark:text-slate-300"
                >
                  {formatInline(value)}
                </p>
              );
            }

            return (
              <p
                key={index}
                className="text-sm leading-7 text-slate-600 dark:text-slate-300"
              >
                {formatInline(value)}
              </p>
            );
          })}
        </div>

        <footer className="mt-10 border-t border-slate-200 pt-6 dark:border-slate-700">
          <Link
            href="/register"
            className="inline-flex rounded-xl bg-emerald-700 px-6 py-3 font-semibold text-white hover:bg-emerald-800"
          >
            {t("backToRegister")}
          </Link>
        </footer>
      </article>
    </main>
  );
}