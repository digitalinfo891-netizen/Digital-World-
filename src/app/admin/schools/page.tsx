import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import SchoolRequestReviewList from "@/components/admin/SchoolRequestReviewList";
export const instant = false;
export default async function AdminSchoolsPage() {
  await requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]);
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <h1 className="text-3xl font-bold text-slate-900 dark:text-white">School Management</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">Review school requests by PIN code. Approve one school for each PIN code while preserving request history.</p>
      </header>
      <SchoolRequestReviewList />
    </div>
  );
}