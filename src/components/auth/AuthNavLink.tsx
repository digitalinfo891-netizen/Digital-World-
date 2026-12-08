"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
type Props = { className: string };
export default function AuthNavLink({ className }: Props) {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (active) setAuthenticated(Boolean(data?.authenticated)); })
      .catch(() => { if (active) setAuthenticated(false); });
    return () => { active = false; };
  }, []);
  return <Link href={authenticated ? "/dashboard" : "/login"} className={className}>{authenticated ? "Dashboard" : "Login"}</Link>;
}
