"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Menu, X } from "lucide-react";

import Wordmark from "@/components/Wordmark";
import type { UsageSummary } from "@/types/auth.types";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/generate", label: "Generate" },
  { href: "/documents", label: "Documents" },
] as const;

const ACCOUNT = [
  { href: "/settings", label: "Settings" },
  { href: "/billing", label: "Billing" },
] as const;

interface Props {
  email: string;
  usage: UsageSummary | null;
  onSignOut: () => void;
  children: React.ReactNode;
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({ href, label, pathname }: { href: string; label: string; pathname: string }) {
  const active: boolean = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`rounded-control px-3 py-2 text-sm font-medium transition-colors duration-150 ${
        active ? "bg-sunken text-ink" : "text-ink-2 hover:text-ink"
      }`}
    >
      {label}
    </Link>
  );
}

/** "42,100 of 200,000 tokens this month" with a thin bar. Links to the billing page. */
function UsageMeter({ usage }: { usage: UsageSummary }) {
  const percent: number = Math.min(100, Math.round((usage.used / Math.max(usage.quota, 1)) * 100));
  return (
    <Link href="/billing" className="flex items-center gap-3 rounded-control hover:text-ink">
      <span className="whitespace-nowrap text-xs tabular-nums text-ink-2">
        {usage.used.toLocaleString()} of {usage.quota.toLocaleString()} tokens this month
      </span>
      <div className="h-1 w-16 overflow-hidden rounded-full bg-sunken">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </Link>
  );
}

/** Settings, Billing and Sign out behind one button. A disclosure, so no arrow-key handling is needed. */
function AccountMenu({
  email,
  usage,
  onSignOut,
}: {
  email: string;
  usage: UsageSummary | null;
  onSignOut: () => void;
}) {
  const [open, setOpen] = useState<boolean>(false);
  const root = useRef<HTMLDivElement>(null);
  const pathname: string = usePathname();
  // On Settings or Billing the closed button still shows where you are.
  const onAccountPage: boolean = ACCOUNT.some((item) => isActive(pathname, item.href));

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent): void => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        className={`btn-quiet ${onAccountPage ? "border-ink-3 text-ink" : ""}`}
        aria-expanded={open}
        aria-controls="account-menu"
        onClick={() => setOpen((value) => !value)}
      >
        Account
        <ChevronDown className="icon" strokeWidth={1.5} />
      </button>
      {open && (
        <div
          id="account-menu"
          className="card absolute right-0 top-full z-20 mt-2 w-64 p-1"
        >
          <p className="truncate px-3 pt-2 text-xs text-ink-3">{email}</p>
          {usage && (
            // The header meter only fits from lg; below that the figure lives here.
            <Link
              href="/billing"
              className="block px-3 pt-1 text-xs tabular-nums text-ink-3 hover:text-ink lg:hidden"
            >
              {usage.used.toLocaleString()} of {usage.quota.toLocaleString()} tokens this month
            </Link>
          )}
          <div className="h-1" />
          {ACCOUNT.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(pathname, item.href) ? "page" : undefined}
              className={`block rounded-control px-3 py-2 text-sm hover:bg-sunken hover:text-ink ${
                isActive(pathname, item.href) ? "bg-sunken text-ink" : "text-ink-2"
              }`}
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={onSignOut}
            className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-sm text-ink-2 hover:bg-sunken hover:text-ink"
          >
            <LogOut className="icon" strokeWidth={1.5} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

/** Header, navigation and the page area shared by every signed-in route. */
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
    <div className="flex h-full flex-col bg-canvas text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
      >
        Skip to content
      </a>

      <header className="z-10 shrink-0 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-6">
          <Link href="/dashboard" aria-label="Quillect home" className="rounded-control">
            <Wordmark />
          </Link>

          <nav aria-label="Primary" className="ml-4 hidden items-center gap-1 md:flex">
            {NAV.map((item) => (
              <NavLink key={item.href} {...item} pathname={pathname} />
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-4">
            {usage && (
              <div className="hidden lg:block">
                <UsageMeter usage={usage} />
              </div>
            )}
            <div className="hidden md:block">
              <AccountMenu email={email} usage={usage} onSignOut={onSignOut} />
            </div>
            <button
              ref={menuButton}
              type="button"
              className="btn-quiet md:hidden"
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
        </div>

        {menuOpen && (
          <nav id="mobile-nav" aria-label="Primary" className="border-t border-line px-6 py-3 md:hidden">
            <div className="flex flex-col gap-1">
              {[...NAV, ...ACCOUNT].map((item) => (
                <NavLink key={item.href} {...item} pathname={pathname} />
              ))}
              <button
                type="button"
                onClick={onSignOut}
                className="flex items-center gap-2 rounded-control px-3 py-2 text-left text-sm font-medium text-ink-2 hover:text-ink"
              >
                <LogOut className="icon" strokeWidth={1.5} />
                Sign out
              </button>
            </div>
            <p className="mt-3 truncate px-3 text-xs text-ink-3">{email}</p>
            {usage && (
              <div className="mt-3 px-3">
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
  );
}
