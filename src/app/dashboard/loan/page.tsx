
import { requireUser } from "@/lib/auth";
import LoanDashboard from "@/components/dashboard/LoanDashboard";

export const instant = false;

export default async function LoanPage() {
  await requireUser();

  return <LoanDashboard />;
}
