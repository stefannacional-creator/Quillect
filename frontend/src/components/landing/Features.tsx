import Reveal from "@/components/landing/Reveal";

const FEATURES = [
  {
    title: "Start from your own material",
    text: "Attach a PDF, a Word file, plain text or Markdown. Quillect uses it as the main reference, so the document is built on your facts.",
  },
  {
    title: "The right kind of document, in the right voice",
    text: "Choose from reports, proposals, white papers, case studies and more, then pick a voice from professional to persuasive.",
  },
  {
    title: "Saved, and only yours",
    text: "Every finished document goes to your library. Documents are stored privately and are only available to your account.",
  },
  {
    title: "Know what you are using",
    text: "A usage meter shows your tokens for the month and your storage as you go, so a limit never comes as a surprise.",
  },
  {
    title: "Your data stays yours",
    text: "Download everything as a zip, or delete your account and all its data from Settings, in one step.",
  },
];

export default function Features() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:py-28">
        <div>
          <Reveal className="lg:sticky lg:top-28">
            <h2
              id="features-heading"
              className="font-serif text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl"
            >
              Made for documents that have to be right
            </h2>
          </Reveal>
        </div>
        <dl>
          {FEATURES.map((feature, index) => (
            <Reveal
              key={feature.title}
              delay={index * 80}
              className="border-t border-line py-7 first:border-t-ink first:pt-6"
            >
              <dt className="text-lg font-medium text-ink">{feature.title}</dt>
              <dd className="mt-2 max-w-xl text-base leading-7 text-ink-2">{feature.text}</dd>
            </Reveal>
          ))}
        </dl>
      </div>
    </section>
  );
}
