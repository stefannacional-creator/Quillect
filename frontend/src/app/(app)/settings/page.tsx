"use client";

import { useEffect, useState } from "react";

import { useApp } from "@/components/AppContext";
import DangerSection from "@/components/settings/DangerSection";
import DataSection from "@/components/settings/DataSection";
import DefaultsSection from "@/components/settings/DefaultsSection";
import ProfileSection from "@/components/settings/ProfileSection";
import SecuritySection from "@/components/settings/SecuritySection";
import Banner from "@/components/ui/Banner";
import Skeleton from "@/components/ui/Skeleton";
import { fetchSettings, type Settings } from "@/utils/settings";

export default function SettingsPage(): JSX.Element {
  const { token, email } = useApp();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<number>(0);

  useEffect(() => {
    const controller: AbortController = new AbortController();
    setError(null);
    fetchSettings(token, controller.signal)
      .then(setSettings)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Something went wrong.");
      });
    return () => controller.abort();
  }, [token, retry]);

  return (
    <div className="mx-auto w-full max-w-[720px] px-6 py-8">
      <h1 className="font-serif text-3xl font-medium tracking-tight text-ink">Settings</h1>

      <div className="mt-6 space-y-6">
        {/* Profile and Defaults need the saved settings. The other sections do not, so a failed
            load leaves them usable. */}
        {settings ? (
          <>
            <ProfileSection token={token} email={email} settings={settings} onSaved={setSettings} />
            <DefaultsSection token={token} settings={settings} onSaved={setSettings} />
          </>
        ) : error ? (
          <Banner
            tone="danger"
            title="Could not load your settings."
            action={
              <button type="button" className="btn-quiet" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </button>
            }
          >
            {error}
          </Banner>
        ) : (
          <div aria-busy className="space-y-6">
            {[0, 1].map((n) => (
              <div key={n} className="card space-y-4 p-6">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-9 w-full max-w-sm" />
                <Skeleton className="h-9 w-24" />
              </div>
            ))}
          </div>
        )}

        <SecuritySection />
        <DataSection token={token} />
        <DangerSection token={token} email={email} />
      </div>
    </div>
  );
}
