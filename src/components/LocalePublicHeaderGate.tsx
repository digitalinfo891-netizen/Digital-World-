
"use client";

import { usePathname } from "@/i18n/navigation";
import LocalizedPublicNavbar from "@/components/LocalizedPublicNavbar";

const hiddenPrefixes = [
  "/admin",
  "/dashboard",
  "/account",
  "/payment",
  "/progress",
  "/courses",
];

export default function LocalePublicHeaderGate() {
  const pathname = usePathname();

  const shouldHide = hiddenPrefixes.some(
    (prefix) =>
      pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (shouldHide) {
    return null;
  }

  return <LocalizedPublicNavbar />;
}
