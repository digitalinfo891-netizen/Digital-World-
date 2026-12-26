
"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { GraduationCap, ArrowRight } from "lucide-react";
import ThemeToggle from "@/components/theme/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import LocalizedAuthNavLink from "@/components/auth/LocalizedAuthNavLink";
import LocalizedMobileNav from "@/components/LocalizedMobileNav";

const links = [
  { key: "home", href: "/" },
  { key: "learnSkills", href: "/learn-skills" },
  { key: "courses", href: "/courses" },
  { key: "aboutUs", href: "/about" },
  { key: "contactUs", href: "/request-support" },
] as const;

export default function LocalizedPublicNavbar() {
  const pathname = usePathname();
  const t = useTranslations("Navigation");

  return (
    <>
      <div className="top-strip">
        <div className="container top-strip-inner">
          <span>{t("topMessage")}</span>
          <span className="top-strip-right">{t("topTagline")}</span>
        </div>
      </div>

      <header className="site-header">
        <nav
          className="container navbar"
          aria-label={t("mainNavigation")}
        >
          <Link href="/" className="brand" aria-label="Digital World home">
            <span className="brand-mark">
              <GraduationCap size={25} strokeWidth={2.2} />
            </span>
            <span className="brand-copy">
              <span className="brand-name">
                Digital <span>World</span>
              </span>
              <span className="brand-caption">
                {t("brandCaption")}
              </span>
            </span>
          </Link>

          <LocalizedMobileNav />

          <div className="nav-links">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`nav-link${pathname === link.href ? " nav-active" : ""}`}
              >
                {t(link.key)}
              </Link>
            ))}
          </div>

          <div className="nav-actions">
            <LanguageSwitcher />
            <ThemeToggle />
            <LocalizedAuthNavLink className="login-link" />
            <Link
              href="/register"
              className="button button-primary nav-register"
            >
              {t("getStarted")} <ArrowRight size={16} />
            </Link>
          </div>
        </nav>
      </header>
    </>
  );
}
