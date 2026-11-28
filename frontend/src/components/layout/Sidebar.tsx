"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FilePlus, LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { displayNameOf, isActive, navItems } from "@/components/layout/nav";
import { Button, Logo, ThemeToggle, badgeStyles, buttonStyles } from "@/components/ui";
import { getDashboardStats } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";
import { readRecentDocs } from "@/lib/recent-docs";
import type { DashboardStats, DocumentSummary } from "@/lib/types";

const STATS_REFRESH_MS = 60_000;

export default function Sidebar() {
  const pathname = usePathname();
  const { signOut, user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recent, setRecent] = useState<DocumentSummary[]>([]);
  const lastFetch = useRef(0);

  // Recent titles live in localStorage; tags come from the API. Refresh the tags
  // at most once a minute instead of on every navigation.
  useEffect(() => {
    setRecent(readRecentDocs());
    if (Date.now() - lastFetch.current < STATS_REFRESH_MS) return;
    lastFetch.current = Date.now();
    getDashboardStats().then(setStats).catch(() => undefined);
  }, [pathname]);

  const name = displayNameOf(user);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-200 md:flex",
        collapsed ? "w-[72px]" : "w-64"
      )}
    >
      <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center" : "justify-between")}>
        {collapsed ? (
          <Logo showName={false} />
        ) : (
          <Link href="/dashboard" aria-label="Quillect home">
            <Logo />
          </Link>
        )}
        {!collapsed && (
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        )}
      </div>

      {collapsed && (
        <Button
          variant="ghost"
          size="icon"
          className="mx-auto"
          onClick={() => setCollapsed(false)}
          aria-label="Expand sidebar"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </Button>
      )}

      <div className="px-3 pt-3">
        <Link
          href="/inventory/new"
          title="New document"
          className={buttonStyles({ size: collapsed ? "icon" : "md", className: cn(collapsed ? "mx-auto flex" : "w-full") })}
        >
          <FilePlus className="h-4 w-4" />
          {!collapsed && "New document"}
        </Link>
      </div>

      <nav aria-label="Main" className="mt-4 space-y-1 px-3">
        {navItems
          .filter((item) => item.href !== "/inventory/new")
          .map((item) => {
            const Icon = item.icon;
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  collapsed && "justify-center px-0",
                  active
                    ? "bg-primary-soft text-primary"
                    : "text-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
      </nav>

      {!collapsed ? (
        <div className="mt-5 flex-1 space-y-6 overflow-y-auto border-t border-border px-4 py-5">
          <section>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Recent</h2>
            <ul className="mt-2 space-y-0.5">
              {recent.slice(0, 5).map((document) => (
                <li key={document.id}>
                  <Link
                    href={`/inventory/${document.id}`}
                    className="block truncate rounded-md px-2 py-1.5 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-fg"
                  >
                    {document.title}
                  </Link>
                </li>
              ))}
              {recent.length === 0 && (
                <li className="px-2 py-1.5 text-sm text-subtle">Nothing opened yet</li>
              )}
            </ul>
          </section>

          {(stats?.top_tags.length ?? 0) > 0 && (
            <section>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-subtle">Tags</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {stats?.top_tags.slice(0, 8).map((tag) => (
                  <Link
                    key={tag.tag}
                    href={`/inventory?tag=${encodeURIComponent(tag.tag)}`}
                    className={cn(badgeStyles("neutral"), "transition-colors hover:bg-primary-soft hover:text-primary")}
                  >
                    {tag.tag}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="flex-1" />
      )}

      <div className={cn("border-t border-border p-3", collapsed ? "space-y-2" : "")}>
        <div className={cn("flex items-center gap-3", collapsed && "flex-col")}>
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold uppercase text-primary"
          >
            {name.charAt(0)}
          </span>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-fg">{name}</p>
              <p className="truncate text-xs text-subtle">{user?.email}</p>
            </div>
          )}
          <ThemeToggle />
          <Button variant="ghost" size="icon" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </aside>
  );
}
