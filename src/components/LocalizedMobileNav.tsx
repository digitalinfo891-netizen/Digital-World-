
"use client";

import { Link } from "@/i18n/navigation";
import { useTranslations } from "next-intl";
import { Menu, X, ArrowRight } from "lucide-react";
import ThemeToggle from "@/components/theme/ThemeToggle";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import LocalizedAuthNavLink from "@/components/auth/LocalizedAuthNavLink";

const links = [
  { key: "home", href: "/" },
  { key: "learnSkills", href: "/learn-skills" },
  { key: "courses", href: "/courses" },
  { key: "aboutUs", href: "/about" },
  { key: "contactUs", href: "/request-support" },
] as const;

export default function LocalizedMobileNav() {
  const t = useTranslations("Navigation");

  return (
    <div className="mobile-nav">
      <ThemeToggle />

      <details className="mobile-menu-details">
        <summary
          className="mobile-menu-button"
          aria-label={t("toggleMenu")}
        >
          <Menu className="mobile-menu-open-icon" size={23} />
          <X className="mobile-menu-close-icon" size={23} />
        </summary>

        <div className="mobile-menu-panel">
          <nav aria-label={t("mobileNavigation")}>
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`mobile-menu-link${link.href === "/" ? " mobile-menu-home" : ""}`}
              >
                {t(link.key)}
              </Link>
            ))}
          </nav>

          <div className="mobile-menu-actions">
            <LocalizedAuthNavLink className="mobile-menu-login" />

            <Link
              href="/register"
              className="button button-primary mobile-menu-register"
            >
              {t("getStarted")} <ArrowRight size={16} />
            </Link>

            <LanguageSwitcher />
          </div>
        </div>
      </details>
    </div>
  );
}
