import type { Metadata } from "next";

import ClosingCta from "@/components/landing/ClosingCta";
import Contact from "@/components/landing/Contact";
import Facts from "@/components/landing/Facts";
import Faq from "@/components/landing/Faq";
import Features from "@/components/landing/Features";
import Hero from "@/components/landing/Hero";
import HowItWorks from "@/components/landing/HowItWorks";
import Plans from "@/components/landing/Plans";
import { SessionProvider } from "@/components/landing/SessionProvider";
import SiteFooter from "@/components/landing/SiteFooter";
import SiteHeader from "@/components/landing/SiteHeader";

const TITLE = "Quillect: write the brief, get the finished document";
const DESCRIPTION =
  "Quillect plans the outline, writes every section and hands you a PDF you can send. Reports, proposals, white papers and more, from a short brief.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website", siteName: "Quillect" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

/** The front door: a public page that explains the product before anyone signs in. */
export default function LandingPage() {
  return (
    <SessionProvider>
      <div className="min-h-screen bg-canvas text-ink">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-control focus:bg-ink focus:px-4 focus:py-2 focus:text-sm focus:text-paper"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="focus:outline-none">
          <Hero />
          <Facts />
          <HowItWorks />
          <Features />
          <Plans />
          <Faq />
          <Contact />
          <ClosingCta />
        </main>
        <SiteFooter />
      </div>
    </SessionProvider>
  );
}
