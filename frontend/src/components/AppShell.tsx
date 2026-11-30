"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PenLine,
  Settings as SettingsIcon,
  X,
  type LucideIcon,
} from "lucide-react";

import Wordmark from "@/components/Wordmark";
import type { UsageSummary } from "@/types/auth.types";

const NAV: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: "/dashboard", label: "Dashboard", Icon: LayoutDashboard },
  { href: "/generate", label: "Generate", Icon: PenLine },
  { href: "/documents", label: "Documents", Icon: FileText },
];

const ACCOUNT: { href: string; label: string; Icon: LucideIcon }[] = [
  { href: "/settings", label: "Settings", Icon: SettingsIcon },
  { href: "/billing", label: "Billing", Icon: CreditCard },
];

interface Props {
  email: string;
  usage: UsageSummary | null;
  onSignOut: () => void;
  children: React.ReactNode;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  href,
  label,
  Icon,
  pathname,
}: {
  href: string;
  label: string;
  Icon: LucideIcon;
  pathname: string;
}) {
  const active: boolean = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
        active ? "bg-sunken text-ink" : "text-ink-2 hover:bg-sunken/60 hover:text-ink"
      }`}
    >
      <Icon className="icon" strokeWidth={1.5} />
      {label}
    </Link>
  );
}

/** "42,100 of 200,000 tokens this month" with a thin bar. Links to the billing page. */
function UsageMeter({ usage }: { usage: UsageSummary }) {
  const percent: number = Math.min(100, Math.round((usage.used / Math.max(usage.quota, 1)) * 100));
  return (
    <Link href="/billing" className="block rounded-control border border-line p-3 hover:bg-sunken/60">
      <span className="block text-xs tabular-nums leading-5 text-ink-2">
        {usage.used.toLocaleString()} of {usage.quota.toLocaleString()} tokens this month
      </span>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-sunken">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </Link>
  );
}

function SignOut({ onSignOut }: { onSignOut: () => void }) {
  return (
    <button
      type="button"
      onClick={onSignOut}
      className="flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left text-sm font-medium text-ink-2 transition-colors duration-150 hover:bg-sunken/60 hover:text-ink"
    >
      <LogOut className="icon" strokeWidth={1.5} />
      Sign out
    </button>
  );
}

/** The sidebar and the page area shared by every signed-in route. */
export default function AppShell({ email, usage, onSignOut, children }: Props) {
  const pathname: string = usePathname();
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="flex h-full flex-col bg-canvas text-ink lg:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
      >
        Skip to content
      </a>

      {/* Sidebar, from lg. Below that the navigation lives behind the Menu button. */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-paper lg:flex">
        <div className="flex h-16 shrink-0 items-center px-5">
          <Link href="/dashboard" aria-label="Quillect home" className="rounded-control">
            <Wordmark />
          </Link>
        </div>

        <nav aria-label="Primary" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3 pt-2">
          <div className="flex flex-col gap-1">
            {NAV.map((item) => (
              <NavLink key={item.href} {...item} pathname={pathname} />
            ))}
          </div>
          <div className="mt-6 flex flex-col gap-1">
            <p className="px-3 pb-1 text-xs font-medium text-ink-3">Account</p>
            {ACCOUNT.map((item) => (
              <NavLink key={item.href} {...item} pathname={pathname} />
            ))}
          </div>
        </nav>

        <div className="shrink-0 space-y-3 border-t border-line p-3">
          {usage && <UsageMeter usage={usage} />}
          <div className="px-1">
            <p className="truncate px-2 text-xs text-ink-3" title={email}>
              {email}
            </p>
          </div>
          <SignOut onSignOut={onSignOut} />
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top bar for tablets and phones */}
        <header className="z-10 shrink-0 border-b border-line bg-paper lg:hidden">
          <div className="flex h-14 items-center justify-between gap-4 px-5">
            <Link href="/dashboard" aria-label="Quillect home" className="rounded-control">
              <Wordmark />
            </Link>
            <button
              ref={menuButton}
              type="button"
              className="btn-quiet"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((value) => !value)}
            >
              {menuOpen ? (
                <X className="icon" strokeWidth={1.5} />
              ) : (
                <Menu className="icon" strokeWidth={1.5} />
              )}
              Menu
            </button>
          </div>

          {menuOpen && (
            <nav id="mobile-nav" aria-label="Primary" className="border-t border-line px-4 py-3">
              <div className="flex flex-col gap-1">
                {[...NAV, ...ACCOUNT].map((item) => (
                  <NavLink key={item.href} {...item} pathname={pathname} />
                ))}
                <SignOut onSignOut={onSignOut} />
              </div>
              <p className="mt-3 truncate px-3 text-xs text-ink-3">{email}</p>
              {usage && (
                <div className="mt-3">
                  <UsageMeter usage={usage} />
                </div>
              )}
            </nav>
          )}
        </header>

        <main id="main" tabIndex={-1} className="flex min-h-0 flex-1 flex-col overflow-y-auto focus:outline-none">
          {children}
        </main>
      </div>
    </div>
  );
}
