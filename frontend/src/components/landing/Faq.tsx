import { ChevronDown } from "lucide-react";

import Reveal from "@/components/landing/Reveal";

const QUESTIONS = [
  {
    q: "What do I need to get started?",
    a: "An email address. Create an account, fill in a short brief and generate. The free plan does not ask for a card.",
  },
  {
    q: "Is what it writes always correct?",
    a: "No. Quillect drafts from your brief and any file you attach, and a draft can contain mistakes. Read it, check the figures and edit it before you send it. You are the editor.",
  },
  {
    q: "Who can see my documents?",
    a: "They are stored privately and are only available to your account. Nobody browsing the site can open them.",
  },
  {
    q: "What can I attach as source material?",
    a: "A PDF, a Word file (DOCX), plain text or Markdown. Quillect uses the text of the file as the main reference for the document.",
  },
  {
    q: "Can I take my documents with me?",
    a: "Yes. Download any document as a PDF or as Markdown, or export everything as a zip from Settings. You can also delete your account and all its data there.",
  },
  {
    q: "What does it cost?",
    a: "Starting is free, with a monthly allowance of tokens and a limit on saved documents. A paid plan with higher limits is on the way.",
  },
];

export default function Faq() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:py-28">
        <Reveal>
          <h2
            id="faq-heading"
            className="font-serif text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl"
          >
            Questions, answered plainly
          </h2>
        </Reveal>
        <Reveal delay={120}>
          {QUESTIONS.map((item) => (
            <details key={item.q} className="faq-item group border-t border-line first:border-t-ink">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium text-ink transition-colors duration-200 hover:text-accent [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown
                  aria-hidden
                  className="icon h-5 w-5 text-ink-2 transition-transform duration-200 group-open:rotate-180"
                  strokeWidth={1.5}
                />
              </summary>
              <p className="max-w-xl pb-6 text-base leading-7 text-ink-2">{item.a}</p>
            </details>
          ))}
        </Reveal>
      </div>
    </section>
  );
}
