"use client";

import { Printer } from "lucide-react";

export default function PrintPdfButton({ label = "Save as PDF" }: { label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="no-print inline-flex items-center gap-2 rounded-xl bg-orange-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-orange-800 dark:bg-purple-700 dark:hover:bg-purple-600"
    >
      <Printer size={17} />
      {label}
    </button>
  );
}
