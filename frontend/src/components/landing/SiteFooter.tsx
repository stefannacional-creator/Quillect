import Link from "next/link";

import { CONTACT_EMAIL, CONTACT_HREF } from "@/components/landing/contactDetails";
import Wordmark from "@/components/Wordmark";

export default function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 py-12 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Wordmark />
          <p className="mt-4 max-w-xs text-sm leading-6 text-ink-2">
            Quillect writes drafts. Read before you send.
          </p>
          <a
            href={CONTACT_HREF}
            className="mt-3 inline-block break-all text-sm text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:decoration-accent"
          >
            {CONTACT_EMAIL}
          </a>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-8 gap-y-3 text-sm text-ink-2">
          <a href="#how" className="transition-colors duration-200 hover:text-ink">How it works</a>
          <a href="#features" className="transition-colors duration-200 hover:text-ink">Features</a>
          <a href="#plans" className="transition-colors duration-200 hover:text-ink">Plans</a>
          <a href="#faq" className="transition-colors duration-200 hover:text-ink">FAQ</a>
          <a href="#contact" className="transition-colors duration-200 hover:text-ink">Contact</a>
          <Link href="/privacy" className="transition-colors duration-200 hover:text-ink">Privacy</Link>
          <Link href="/terms" className="transition-colors duration-200 hover:text-ink">Terms</Link>
          <Link href="/login" className="transition-colors duration-200 hover:text-ink">Sign in</Link>
        </nav>
      </div>
    </footer>
  );
}
