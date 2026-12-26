
"use client";

import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";

type Props = {
  className: string;
};

export default function LocalizedAuthNavLink({ className }: Props) {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const t = useTranslations("Navigation");

  useEffect(() => {
    let active = true;

    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active) setAuthenticated(Boolean(data?.authenticated));
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Link
      href={authenticated ? "/dashboard" : "/login"}
      className={className}
    >
      {authenticated ? t("dashboard") : t("login")}
    </Link>
  );
}
