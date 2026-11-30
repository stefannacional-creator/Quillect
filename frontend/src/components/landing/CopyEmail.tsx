"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

import { CONTACT_EMAIL } from "@/components/landing/contactDetails";

/** Copies the address, for people whose device has no mail app set up. */
export default function CopyEmail() {
  const [copied, setCopied] = useState<boolean>(false);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The address is printed on the page, so it can still be selected and copied by hand.
    }
  };

  return (
    <button type="button" onClick={copy} className="btn-quiet px-5 py-2.5 text-sm">
      {copied ? (
        <>
          <Check className="icon text-ok" strokeWidth={2} />
          Copied
        </>
      ) : (
        <>
          <Copy className="icon" strokeWidth={1.5} />
          Copy address
        </>
      )}
    </button>
  );
}
