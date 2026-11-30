import type { Metadata } from "next";

// A shared link is private: search engines must not index it, and the address must not leak
// to other sites through the Referer header.
export const metadata: Metadata = {
  title: "Shared document",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function SharedLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
