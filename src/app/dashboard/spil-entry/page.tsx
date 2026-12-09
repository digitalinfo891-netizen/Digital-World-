import { requireUser } from "@/lib/auth";
import DashboardShell from "@/components/dashboard/DashboardShell";
import SpillEntryClient from "./SpillEntryClient";

export const instant = false;

export default async function SpillEntryPage() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";
  return (
    <DashboardShell userName={user.name} userEmail={user.email ?? ""} role={user.role} isAdmin={isAdmin}>
      <SpillEntryClient />
    </DashboardShell>
  );
}