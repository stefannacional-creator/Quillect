import type { ReactNode } from "react";
import { Check } from "lucide-react";

import { Logo, ThemeToggle } from "@/components/ui";

const steps = ["Outline planned", "Sections drafted", "Ready to export"];

function BrandPanel() {
  return (
    <div className="hidden flex-col justify-between p-12 lg:flex">
      <Logo />

      <div className="max-w-md animate-fade-up">
        <h2 className="font-serif text-5xl font-semibold leading-[1.05] tracking-tight text-fg">
          Describe it. Quillect writes the first draft.
        </h2>
        <p className="mt-5 text-base leading-7 text-muted">
          An agent plans the outline, writes each section and formats the result.
          You edit, tag and export it as a PDF.
        </p>

        <div
          className="mt-10 rounded-2xl border border-border bg-surface p-5 shadow-card"
          aria-hidden="true"
        >
          <div className="h-3 w-2/5 rounded bg-fg/80" />
          <div className="mt-4 space-y-2.5">
            {["w-full", "w-11/12", "w-4/5"].map((width, index) => (
              <div
                key={width}
                className={`write-line h-2 rounded bg-border-strong ${width}`}
                style={{ animationDelay: `${300 + index * 220}ms` }}
              />
            ))}
          </div>
          <ul className="mt-5 flex flex-wrap gap-2">
            {steps.map((step) => (
              <li
                key={step}
                className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-2 py-1 text-xs font-medium text-success"
              >
                <Check className="h-3 w-3" />
                {step}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <p className="text-xs text-subtle">Your documents stay private to your account.</p>
    </div>
  );
}

export default function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="auth-grid-bg pointer-events-none absolute inset-0" />

      <div className="relative mx-auto grid min-h-screen max-w-7xl lg:grid-cols-[1.1fr_0.9fr]">
        <BrandPanel />

        <section className="flex flex-col px-4 py-6 sm:px-8">
          <div className="flex items-center justify-between lg:justify-end">
            <Logo className="lg:hidden" />
            <ThemeToggle />
          </div>

          <div className="flex flex-1 items-center justify-center py-8">
            <div className="w-full max-w-md animate-fade-up rounded-2xl border border-border bg-surface p-7 shadow-pop sm:p-9">
              <h1 className="font-serif text-3xl font-semibold tracking-tight text-fg">
                {title}
              </h1>
              {subtitle && <p className="mt-2 text-sm leading-6 text-muted">{subtitle}</p>}
              <div className="mt-7">{children}</div>
              {footer && (
                <p className="mt-7 text-center text-sm text-muted">{footer}</p>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
