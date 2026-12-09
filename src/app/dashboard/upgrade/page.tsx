import { requireUser } from "@/lib/auth";
import DashboardShell from "@/components/dashboard/DashboardShell";
import UpgradeWalletClient from "./UpgradeWalletClient";

export const instant = false;

export default async function UpgradePage() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN" || user.role === "SUPER_ADMIN";

  return (
    <DashboardShell userName={user.name} userEmail={user.email ?? ""} role={user.role} isAdmin={isAdmin}>
      <UpgradeWalletClient />
    </DashboardShell>
  );
}
