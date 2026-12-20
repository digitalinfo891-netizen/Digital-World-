"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LogoutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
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
    <button onClick={logout} disabled={busy}
      className="w-full rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-sm font-bold text-orange-900 transition hover:bg-orange-100 disabled:opacity-60 dark:border-purple-500 dark:bg-purple-950/60 dark:text-purple-100 dark:hover:bg-purple-900">
      {busy ? "Logging out..." : "Log Out"}
    </button>
  );
}

