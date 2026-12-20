"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";

type LogoutButtonProps = {
  compact?: boolean;
};

export default function LogoutButton({ compact = false }: LogoutButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error("Logout failed");
      router.replace("/login");
      router.refresh();
    } catch {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      aria-label={busy ? "Logging out" : "Log Out"}
      title={busy ? "Logging out" : "Log Out"}
      className={compact
        ? "dw-logout-button dw-logout-button-compact inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-300 bg-orange-50 text-orange-950 shadow-sm transition hover:bg-orange-100 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-100 dark:hover:bg-purple-900"
        : "dw-logout-button flex w-full items-center justify-center gap-2 rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-[13px] font-semibold text-orange-950 shadow-sm transition hover:bg-orange-100 focus:outline-none focus:ring-2 focus:ring-orange-500 disabled:cursor-not-allowed disabled:opacity-60 dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-100 dark:hover:bg-purple-900"
      }
    >
      <LogOut size={18} strokeWidth={3} aria-hidden="true" className="!block !shrink-0 !opacity-100 !text-orange-950 dark:!text-purple-100" style={{ color: "currentColor", stroke: "currentColor", opacity: 1 }} />
      {!compact && <span className="!text-[13px] !font-semibold !text-orange-950 dark:!text-purple-100">{busy ? "Logging out..." : "Log Out"}</span>}
    </button>
  );
}
