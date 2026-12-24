
import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import SupportRequestManager from "@/components/admin/SupportRequestManager";

export const instant = false;

export default async function AdminSupportRequestsPage() {
  await requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-100 via-amber-50 to-yellow-100 p-6 shadow-sm dark:border-purple-700 dark:from-[#24143d] dark:via-[#301747] dark:to-[#421b50]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-orange-950 dark:text-white">
              Support Requests
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700 dark:text-purple-100">
              Review visitor support requests, contact members and manage
              their resolution status.
            </p>
          </div>

          <span className="rounded-full border border-orange-300 bg-white/80 px-4 py-2 text-xs font-bold tracking-wide text-orange-800 dark:border-pink-500/40 dark:bg-pink-500/15 dark:text-pink-200">
            ADMIN REVIEW
          </span>
        </div>
      </header>

      <SupportRequestManager />
    </div>
  );
}
