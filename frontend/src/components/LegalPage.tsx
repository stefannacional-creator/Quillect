import Link from "next/link";
import { ArrowLeft } from "lucide-react";

import Wordmark from "@/components/Wordmark";

/** The frame for the privacy policy and the terms: a plain, readable column. */
export default function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl px-6 py-10">
      <div className="flex items-center justify-between">
        <Link href="/" aria-label="Quillect home">
          <Wordmark />
        </Link>
        <Link href="/" className="inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink">
          <ArrowLeft className="icon" strokeWidth={1.5} /> Home
        </Link>
      </div>
      <h1 className="mt-14 font-serif text-4xl font-medium tracking-tight text-ink">{title}</h1>
      <p className="mt-2 text-sm text-ink-3">Last updated {updated}</p>
      <div className="mt-10 space-y-8 text-[15px] leading-7 text-ink-2 [&_h2]:mb-2 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:font-medium [&_h2]:text-ink [&_li]:mt-1.5 [&_strong]:font-medium [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </div>
  );
}
