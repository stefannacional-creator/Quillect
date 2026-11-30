import type { Metadata } from "next";

import LegalPage from "@/components/LegalPage";
import { CONTACT_EMAIL } from "@/components/landing/contactDetails";

export const metadata: Metadata = { title: "Terms of Use" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="November 2026">
      <p>
        By creating an account or using Quillect you agree to these terms. Questions:{" "}
        <a className="underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
      </p>

      <section>
        <h2>The service</h2>
        <p>
          Quillect writes drafts of documents from your instructions using an AI model, and lets you edit, export and share them.
          The drafts are a starting point. Read and check everything before you rely on it or send it to anyone.
        </p>
      </section>

      <section>
        <h2>Your content</h2>
        <ul>
          <li>You own what you put in and what you create. We use it only to run the service for you.</li>
          <li>You are responsible for having the right to submit what you submit, including reference files, and for what you share by link.</li>
          <li>AI output can be wrong, incomplete or similar to other text. Facts, figures, names and dates must be checked by you. We do not guarantee that any document is accurate or fit for a purpose, including job applications.</li>
        </ul>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>You are responsible for keeping your password safe and for what happens under your account.</li>
          <li>Use an email address you can read, so you can confirm your account and reset your password.</li>
        </ul>
      </section>

      <section>
        <h2>Acceptable use</h2>
        <ul>
          <li>Do not try to break, overload or reverse-engineer the service, or get around the limits of your plan.</li>
          <li>Do not use it to produce unlawful, harmful or deceptive content, or to harass anyone.</li>
          <li>Do not submit information you have no right to share, such as an employer&rsquo;s or client&rsquo;s confidential material.</li>
        </ul>
      </section>

      <section>
        <h2>Plans, limits and payment</h2>
        <p>
          Each plan has a monthly allowance of tokens, a number of saved documents and an amount of storage, shown in the app.
          We may also apply a daily limit to protect the service. Paid plans renew monthly until you cancel.
        </p>
      </section>

      <section>
        <h2>Cancelling and refunds</h2>
        <p>
          You can cancel at any time from Billing. You keep your paid plan until the end of the period you have paid for, and your documents stay yours.
          Payments are not refunded for a period already started, except where the law says otherwise or we have made a mistake. Write to us if something went wrong and we will look at it.
        </p>
      </section>

      <section>
        <h2>Availability and liability</h2>
        <p>
          The service is provided as is, without warranties, and may be unavailable from time to time.
          To the extent the law allows, we are not liable for indirect or consequential losses, or for loss of data you chose not to export.
        </p>
      </section>

      <section>
        <h2>Ending things</h2>
        <p>You can delete your account at any time in Settings. We may suspend accounts that break these terms.</p>
      </section>
    </LegalPage>
  );
}
