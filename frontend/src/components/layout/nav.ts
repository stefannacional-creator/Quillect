import { FilePlus, FolderOpen, LayoutDashboard, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inventory", label: "Documents", icon: FolderOpen },
  { href: "/inventory/new", label: "New", icon: FilePlus },
  { href: "/settings", label: "Settings", icon: Settings },
];

/** "/inventory" owns its detail pages, but "/inventory/new" is its own item. */
export function isActive(pathname: string, href: string): boolean {
  if (pathname === href) return true;
  if (href === "/inventory") {
    return pathname.startsWith("/inventory/") && !pathname.startsWith("/inventory/new");
  }
  return false;
}

export function displayNameOf(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown>;
} | null): string {
  const metadata = user?.user_metadata?.display_name;
  if (typeof metadata === "string" && metadata.trim()) return metadata.trim();
  return user?.email?.split("@")[0] || "User";
}
