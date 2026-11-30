import Link from "next/link";

import { HeaderActions } from "@/components/landing/SessionProvider";
import Wordmark from "@/components/Wordmark";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#plans", label: "Plans" },
  { href: "#faq", label: "FAQ" },
] as const;

export default function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-6">
        <Link href="/" aria-label="Quillect home" className="rounded-control">
          <Wordmark />
        </Link>

        <nav aria-label="Sections" className="ml-6 hidden items-center gap-7 md:flex">
          {LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-sm text-ink-2 transition-colors duration-150 hover:text-ink"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-5">
          <HeaderActions />
        </div>
      </div>
    </header>
  );
}
