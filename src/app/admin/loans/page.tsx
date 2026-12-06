import { UserRole } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import LoansManager from "@/components/admin/LoansManager";

export const instant = false;

export default async function AdminLoansPage() {
  await requireRole([UserRole.ADMIN, UserRole.SUPER_ADMIN]);

  return <LoansManager />;
}