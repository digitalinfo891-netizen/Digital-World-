import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import SchoolRequestReviewList from "@/components/admin/SchoolRequestReviewList";
import ApprovedSchoolList from "@/components/admin/ApprovedSchoolList";

export const instant = false;

export default async function AdminSchoolsPage() {
  await requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]);
  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header className="rounded-2xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 p-6 shadow-sm dark:border-purple-800 dark:from-purple-950 dark:to-slate-900">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">School Management</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">View approved schools and review new school requests. Approve one school for each PIN code while preserving request history.</p>
      </header>
      <ApprovedSchoolList />
      <div className="border-t border-slate-200 pt-8 dark:border-slate-700">
        <SchoolRequestReviewList />
      </div>
    </div>
  );
}