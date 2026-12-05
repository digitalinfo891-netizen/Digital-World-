
import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import ProfileChangeReviewList from "@/components/admin/ProfileChangeReviewList";

export const instant = false;

export default async function AdminProfileChangeRequestsPage() {
  await requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white">
              Profile Change Requests
            </h1>
            <p className="mt-2 text-slate-600 dark:text-slate-300">
              Review and approve member requests for personal profile,
              USDT wallet and bank detail changes.
            </p>
          </div>

          <span className="rounded-full bg-blue-100 px-4 py-2 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
            ADMIN REVIEW
          </span>
        </div>
      </header>

      <ProfileChangeReviewList />
    </div>
  );
}
