
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  ChartNoAxesCombined,
  UserRound,
  Wallet,
  Gift,
  Users,
  Activity,
  Coins,
  Building2,
  ShieldCheck,
  ClipboardCheck,
  Menu,
  X,
  GraduationCap,
  Globe,
  ChevronDown,
  Map,
  ArrowUpCircle,
  Bot,
  ClipboardList,
  CheckCircle,
  MessageCircle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import ThemeToggle from "@/components/theme/ThemeToggle";
import LogoutButton from "@/components/auth/LogoutButton";
import FloatingMessages from "@/components/messages/FloatingMessages";

type DashboardShellProps = {
  children: React.ReactNode;
  userName: string;
  userEmail: string;
  role: string;
  isAdmin: boolean;
};

type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

const learnerItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Profile", href: "/account", icon: UserRound },
  { label: "My Courses", href: "/courses", icon: BookOpen },
  { label: "Learning Progress", href: "/progress", icon: ChartNoAxesCombined },
  { label: "Payments", href: "/payment", icon: Wallet },
  { label: "Payment History", href: "/payment#payment-history", icon: Activity },
  { label: "Invite & Earn", href: "/dashboard/inviteandearn", icon: Users },
  { label: "Activity", href: "/dashboard/activity", icon: Activity },
  { label: "Messages", href: "/dashboard/messages", icon: MessageCircle },
];

const walletItems: NavItem[] = [
  { label: "Credit", href: "/dashboard/loan", icon: Coins },
  { label: "Reward", href: "/dashboard/rewards", icon: Gift },
  { label: "Tour", href: "/dashboard/tour", icon: Map },
  { label: "Upgrade", href: "/dashboard/upgrade", icon: ArrowUpCircle },
  { label: "Spill Entry", href: "/dashboard/spil-entry", icon: ClipboardList },

  { label: "Activation", href: "/dashboard/activation", icon: CheckCircle },
];

const franchiseItems: NavItem[] = [
  {
    label: "My Classes",
    href: "/dashboard/franchise",
    icon: LayoutDashboard,
  },
  {
    label: "Book a Class",
    href: "/dashboard/franchise/buy",
    icon: Building2,
  },
];

const adminItems: NavItem[] = [
  { label: "Admin Panel", href: "/admin", icon: ShieldCheck },
  { label: "Payment Verification", href: "/admin/payments", icon: ClipboardCheck },
];

export default function DashboardShell({
  children,
  userName,
  userEmail,
  role,
  isAdmin,
}: DashboardShellProps) {
  const pathname = usePathname();

  const [mobileOpen, setMobileOpen] = useState(false);

  const [walletOpen, setWalletOpen] = useState(() =>
    walletItems.some(
      (item) =>
        pathname === item.href ||
        pathname.startsWith(`${item.href}/`)
    )
  );

  const [franchiseOpen, setFranchiseOpen] = useState(() =>
    franchiseItems.some(
      (item) =>
        pathname === item.href ||
        pathname.startsWith(`${item.href}/`)
    )
  );

  function getNavClass(active: boolean) {
  return `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition-colors duration-200 ${
    active
      ? "!bg-gradient-to-r !from-orange-800 !to-amber-600 !text-white shadow-md shadow-orange-900/20 dark:!from-purple-700 dark:!to-pink-600"
      : "!bg-transparent !text-white hover:!bg-white/20 hover:!text-white dark:!text-white dark:hover:!bg-pink-500/20 dark:hover:!text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
  }`;
}

  function isActive(href: string) {
    const baseHref = href.split("#")[0];
    if (baseHref === "/dashboard") return pathname === baseHref;

    return (
      pathname === baseHref ||
      pathname.startsWith(`${baseHref}/`)
    );
  }

  function renderNavItem(item: NavItem) {
    const Icon = item.icon;
    const active = isActive(item.href);

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileOpen(false)}
        aria-current={active ? "page" : undefined}
        className={getNavClass(active)}
      >
        <Icon size={19} className="shrink-0" />
        <span>{item.label}</span>
      </Link>
    );
  }

  const walletActive = walletItems.some((item) =>
    isActive(item.href)
  );

  const franchiseActive = franchiseItems.some((item) =>
    isActive(item.href)
  );

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
        <Link
          href="/dashboard"
          className="flex items-center gap-3"
          onClick={() => setMobileOpen(false)}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-700 text-white dark:bg-purple-600">
            <GraduationCap size={23} />
          </span>

          <span>
            <span className="block text-base font-black tracking-tight text-slate-900 dark:text-white">
              DIGITAL WORLD
            </span>
            <span className="block text-[10px] font-bold tracking-[0.15em] text-slate-500">
              LEARN. SKILL. GROW.
            </span>
          </span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          aria-label="Close navigation"
        >
          <X size={21} />
        </button>
      </div>

      <nav
        aria-label="Dashboard navigation"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-5"
      >
        <p className="mb-3 px-3 text-[10px] font-extrabold tracking-[0.18em] text-slate-400">
          LEARNING
        </p>

        {learnerItems.slice(0, 5).map(renderNavItem)}

        {/* WALLET PARENT MENU */}
        <button
          type="button"
          onClick={() => setWalletOpen((open) => !open)}
          aria-expanded={walletOpen}
          className={`w-full ${getNavClass(walletActive)}`}
        >
          <Wallet size={19} className="shrink-0" />

          <span className="flex-1 text-left">
            Wallet
          </span>

          <ChevronDown
            size={17}
            className={`transition-transform ${
              walletOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* WALLET SUBMENU */}
        {walletOpen && (
          <div className="ml-3 space-y-1 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
            {walletItems.map(renderNavItem)}
          </div>
        )}

        {renderNavItem({
          label: "School",
          href: "/dashboard/school",
          icon: Bot,
        })}

        {/* FRANCHISE PARENT MENU */}
        <button
          type="button"
          onClick={() => setFranchiseOpen((open) => !open)}
          aria-expanded={franchiseOpen}
          className={`w-full ${getNavClass(franchiseActive)}`}
        >
          <Building2 size={19} className="shrink-0" />

          <span className="flex-1 text-left">
            Classes
          </span>

          <ChevronDown
            size={17}
            className={`transition-transform ${
              franchiseOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* FRANCHISE SUBMENU */}
        {franchiseOpen && (
          <div className="ml-3 space-y-1 border-l-2 border-slate-200 pl-3 dark:border-slate-700">
            {franchiseItems.map(renderNavItem)}
          </div>
        )}

        {learnerItems.slice(5).map(renderNavItem)}

        {isAdmin && (
          <>
            <div className="my-5 border-t border-slate-200 dark:border-slate-800" />

            <p className="mb-3 px-3 text-[10px] font-extrabold tracking-[0.18em] text-slate-400">
              ADMINISTRATION
            </p>

            {adminItems.map(renderNavItem)}
          </>
        )}
      </nav>

      <div className="shrink-0 border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="mb-3 min-w-0 rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
            {userName}
          </p>

          <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
            {userEmail || "Digital World member"}
          </p>

          <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-orange-800 dark:text-pink-300">
            {role.replaceAll("_", " ")}
          </p>
        </div>

        <Link
          href="/"
          className={`${getNavClass(false)} !text-white dark:!text-slate-300`}
        >
          <Globe size={18} className="!text-white dark:!text-slate-300" />
          Visit Website</Link>
        <Link href="/dashboard/messages" onClick={() => setMobileOpen(false)} className={`${getNavClass(isActive("/dashboard/messages"))} !text-white dark:!text-slate-300`}>
          <MessageCircle size={18} className="!text-white dark:!text-slate-300" />
          Customer Support
        </Link>
        <div className="mt-2">
          <LogoutButton />
        </div>
      </div>
    </div>
  );

  return (
    <div className="dw-dashboard-shell">
      {/* DESKTOP SIDEBAR */}
      <aside className="dw-dashboard-sidebar fixed inset-y-0 left-0 z-40 hidden w-[260px] border-r lg:block">
        {sidebar}
      </aside>

      {/* MOBILE SIDEBAR */}
      {mobileOpen && (
        <>
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm lg:hidden"
          />

          <aside className="dw-dashboard-sidebar fixed inset-y-0 left-0 z-50 w-[285px] max-w-[85vw] border-r shadow-2xl lg:hidden">
            {sidebar}
          </aside>
        </>
      )}

      <div className="min-h-screen lg:pl-[260px]">
        <header className="dw-dashboard-header sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-3 border-b px-4 shadow-sm backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-white/40 p-2 text-white hover:bg-white/20 dark:border-purple-400/40 dark:text-white dark:hover:bg-pink-500/20 lg:hidden"
              aria-label="Open navigation"
              aria-expanded={mobileOpen}
            >
              <Menu size={21} />
            </button>

            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-white dark:text-white sm:text-base">
                Welcome, {userName}
              </p>

              <p className="hidden text-xs text-white/85 dark:text-purple-100 sm:block">
                Your Digital World learning workspace
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isAdmin && (
              <Link
                href="/admin/payments"
                className="hidden rounded-lg border border-white/40 px-3 py-2 text-xs font-bold text-white hover:bg-white/20 dark:border-pink-400/40 dark:text-white dark:hover:bg-pink-500/20 sm:inline-flex"
              >
                Payment Verification
              </Link>
            )}

            <ThemeToggle />
            <LogoutButton compact />
          </div>
        </header>

        <div className="dw-dashboard-content">
          {children}
        </div>
      </div>
      {pathname !== "/dashboard/messages" && <FloatingMessages />}
    </div>
  );
}
