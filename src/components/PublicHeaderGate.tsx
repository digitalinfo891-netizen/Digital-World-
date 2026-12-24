"use client";

import { usePathname } from "next/navigation";
import PublicNavbar from "@/components/PublicNavbar";

const dashboardPrefixes = [
  "/admin",
  "/dashboard",
  "/account",
  "/payment",
  "/progress",
  "/courses",
];

export default function PublicHeaderGate() {
  const pathname = usePathname();

  const isDashboardRoute = dashboardPrefixes.some(
    (prefix) =>
      pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isDashboardRoute) {
    return null;
  }

  return <PublicNavbar />;
}