import { requireUser } from "@/lib/auth";
import DashboardShell from "@/components/dashboard/DashboardShell";
import SchoolDirectory from "@/components/dashboard/SchoolDirectory";

export const instant = false;

export default async function SchoolPage() {
  const user = await requireUser();

  const isAdmin =
    user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  return (
    <DashboardShell
      userName={user.name}
      userEmail={user.email ?? ""}
      role={user.role}
      isAdmin={isAdmin}
    >
      <main className="dw-dashboard-main min-h-screen text-slate-900">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <SchoolDirectory />
        </div>
      </main>
    </DashboardShell>
  );
}