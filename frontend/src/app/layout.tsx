import type { Metadata } from "next";
import { Instrument_Sans, Newsreader } from "next/font/google";
import "./globals.css";

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

// Used only for the wordmark, headlines and the document itself.
const serif = Newsreader({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
  // Next has no size-adjust metrics for Newsreader; skip them to silence the build warning.
  adjustFontFallback: false,
});

// Link previews (Open Graph, Twitter) need an absolute address. Set NEXT_PUBLIC_SITE_URL to your own
// domain; otherwise Vercel's production address is used, and localhost when running locally.
const siteUrl: string =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Quillect",
  description: "Write the brief, get a finished document.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full ${sans.variable} ${serif.variable}`}>
      <body className="h-full font-sans">{children}</body>
    </html>
  );
}
