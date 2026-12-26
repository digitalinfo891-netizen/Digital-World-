"use client";

import Link from "next/link";
import RootLanguageSwitcher from "@/components/RootLanguageSwitcher";
import { usePathname } from "next/navigation";
import { GraduationCap, ArrowRight } from "lucide-react";
import ThemeToggle from "@/components/theme/ThemeToggle";
import AuthNavLink from "@/components/auth/AuthNavLink";
import MobileNav from "@/components/MobileNav";

const links = [
  { label: "Home", href: "/" },
  { label: "Learn Skills", href: "/learn-skills" },
  { label: "Courses", href: "/courses" },
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/request-support" },
];

export default function PublicNavbar() {
  const pathname = usePathname();

  return (
    <>
      <div className="top-strip">
        <div className="container top-strip-inner">
          <span>Knowledge is your power. Skills are your future.</span>
          <span className="top-strip-right">Learn. Practise. Grow.</span>
        </div>
      </div>

      <header className="site-header">
        <nav className="container navbar" aria-label="Main navigation">
          <Link href="/" className="brand" aria-label="Digital World home">
            <span className="brand-mark">
              <GraduationCap size={25} strokeWidth={2.2} />
            </span>
            <span className="brand-copy">
              <span className="brand-name">
                Digital <span>World</span>
              </span>
              <span className="brand-caption">
                LEARN. SKILL. GROW. EARN.
              </span>
            </span>
          </Link>

          <MobileNav />

          <div className="nav-links">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`nav-link${pathname === link.href ? " nav-active" : ""}`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="nav-actions">
<RootLanguageSwitcher />
            <ThemeToggle />
            <AuthNavLink className="login-link" />
            <Link href="/register" className="button button-primary nav-register">
              Get Started <ArrowRight size={16} />
            </Link>
          </div>
        </nav>
      </header>
    </>
  );
}