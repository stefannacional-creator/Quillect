import type { Metadata } from "next";

import LegalPage from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/components/landing/contactDetails";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="November 2026">
      <p>
        This explains what Quillect stores about you, who processes it, and how to remove it. It is written plainly on purpose.
        Questions: <a className="underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <section>
        <h2>What we store</h2>
        <ul>
          <li><strong>Account:</strong> your email address. Your password is stored hashed by our sign-in provider, and we never see it.</li>
          <li><strong>Documents:</strong> what you ask for (title, type, style, the brief, any details you fill in), the document that is written, and every version of it if you edit it.</li>
          <li><strong>Reference files:</strong> the text taken from a file you attach is sent with your request. The file itself is not kept.</li>
          <li><strong>Usage:</strong> the number of tokens each generation or rewrite used, and when, to apply your plan&rsquo;s limits.</li>
          <li><strong>Settings and plan:</strong> your name, default choices, and the plan you are on.</li>
          <li><strong>Share links:</strong> if you make one, a one-way hash of its address (not the address itself), its expiry, and how many times it was opened. We do not record who opened it.</li>
        </ul>
      </section>

      <section>
        <h2>Who processes it</h2>
        <ul>
          <li><strong>An AI model provider</strong> receives your brief, any reference text, and the document text it works on, to write and rewrite documents. Do not include anything you are not allowed to share with a third-party service.</li>
          <li><strong>Supabase</strong> hosts sign-in and the database and file storage.</li>
          <li><strong>Stripe</strong> handles payment if you subscribe. We never see your card number.</li>
          <li><strong>Our hosting providers</strong> run the website and the API.</li>
        </ul>
        <p className="mt-3">We do not sell your data and we do not show advertising.</p>
      </section>

      <section>
        <h2>Shared documents</h2>
        <p>
          A share link lets anyone who has it read the current version of that document without signing in. They cannot edit it.
          You can revoke a link at any time and it stops working at once. Links you give out can end up in browser history and server logs, so use a short expiry for anything sensitive.
        </p>
      </section>

      <section>
        <h2>Your controls</h2>
        <ul>
          <li>Download everything we hold about you from Settings.</li>
          <li>Delete any document, which also deletes its versions and its share links.</li>
          <li>Delete your account from Settings. This removes your account, documents, versions, links and settings, and cancels any subscription.</li>
        </ul>
      </section>

      <section>
        <h2>Cookies and storage on your device</h2>
        <p>
          Your sign-in session and a draft of what you are typing (so a refresh does not lose it) are kept in your browser&rsquo;s local storage.
          We do not use advertising or tracking cookies.
        </p>
      </section>

      <section>
        <h2>How long we keep things</h2>
        <p>
          Documents and settings are kept until you delete them or your account. Records of unfinished or interrupted generations are removed after seven days.
          Backups held by our providers can keep deleted data for a short time before they are overwritten.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>If this policy changes in a way that matters, we will update the date above and tell you in the app.</p>
      </section>
    </LegalPage>
  );
}
