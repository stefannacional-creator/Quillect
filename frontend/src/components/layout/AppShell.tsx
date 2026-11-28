"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

import MobileNav from "@/components/layout/MobileNav";
import Sidebar from "@/components/layout/Sidebar";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";

function OfflineBanner() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (online) return null;
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-accent-soft px-4 py-2 text-sm font-medium text-accent"
    >
      <WifiOff className="h-4 w-4" />
      You are offline. Changes can&apos;t be saved until you reconnect.
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { isSigningOut, loading, user } = useAuth();

  useEffect(() => {
    if (loading || user || isSigningOut()) return;
    // Remember where they were headed so sign-in can bring them back.
    const target = `${pathname}${window.location.search}`;
    router.replace(
      pathname === "/dashboard" ? "/login" : `/login?next=${encodeURIComponent(target)}`
    );
  }, [isSigningOut, loading, pathname, router, user]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-sm text-muted">
        <Spinner className="h-4 w-4 text-primary" />
        Loading Quillect...
      </div>
    );
  }

  return (
    <div className="min-h-screen md:flex">
      <MobileNav />
      <Sidebar />
      <div className="min-w-0 flex-1">
        <OfflineBanner />
        <main className="px-4 pb-24 pt-6 md:px-10 md:pb-12 md:pt-9">{children}</main>
      </div>
    </div>
  );
}
