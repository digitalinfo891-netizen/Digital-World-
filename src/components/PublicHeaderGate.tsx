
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

const localePrefixes = [
  "/en", "/gu", "/hi", "/ar", "/ur", "/bn",
  "/ta", "/te", "/ml", "/mr", "/kn", "/pa",
];

export default function PublicHeaderGate() {
  const pathname = usePathname();

  const isLocaleRoute = localePrefixes.some(
    (locale) =>
      pathname === locale || pathname.startsWith(`${locale}/`)
  );

  const isDashboardRoute = dashboardPrefixes.some(
    (prefix) =>
      pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (isLocaleRoute || isDashboardRoute) {
    return null;
  }

  return <PublicNavbar />;
}
