import CountUp from "@/components/landing/CountUp";
import Reveal from "@/components/landing/Reveal";
import { DOCUMENT_TYPES, STYLES } from "@/utils/documentOptions";

const FACTS: { value: number; label: string }[] = [
  { value: DOCUMENT_TYPES.length, label: "kinds of document" },
  { value: STYLES.length, label: "writing styles" },
  { value: 4, label: "file types to attach: PDF, DOCX, TXT, Markdown" },
  { value: 2, label: "formats to download: PDF and Markdown" },
];

/** What it can do, in numbers and in the actual list of document types. Both come from the app. */
export default function Facts() {
  return (
    <section aria-labelledby="facts-heading" className="border-y border-line bg-paper">
      <div className="mx-auto max-w-[1200px] px-6 py-14">
        <h2 id="facts-heading" className="sr-only">
          What Quillect can write
        </h2>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-4">
          {FACTS.map((fact, index) => (
            <Reveal key={fact.label} delay={index * 90} className="border-t border-ink pt-4">
              <dt className="sr-only">{fact.label}</dt>
              <dd>
                <span className="block font-serif text-5xl font-medium tabular-nums tracking-tight text-ink">
                  <CountUp value={fact.value} />
                </span>
                <span className="mt-2 block text-sm leading-6 text-ink-2">{fact.label}</span>
              </dd>
            </Reveal>
          ))}
        </dl>

        <Reveal as="ul" className="mt-14 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
          {DOCUMENT_TYPES.map((type) => (
            <li key={type} className="border-t border-line py-3 text-sm text-ink">
              {type}
            </li>
          ))}
        </Reveal>
        <p className="mt-6 text-sm leading-6 text-ink-2">
          In your choice of voice: {STYLES.join(", ")}.
        </p>
      </div>
    </section>
  );
}
