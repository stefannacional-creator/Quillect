import { ActivityCard, BriefMini, DoneMini } from "@/components/landing/Mini";
import Reveal from "@/components/landing/Reveal";

const STEPS = [
  {
    n: "01",
    title: "Write the brief",
    text: "Give it a title, choose the kind of document and the voice, and say what it should cover. Attach a file if you have source material.",
    visual: <BriefMini />,
  },
  {
    n: "02",
    title: "Watch it work",
    text: "The agent plans the outline, then writes each section in turn. You can follow every step as it happens, and stop it at any point.",
    visual: <ActivityCard />,
  },
  {
    n: "03",
    title: "Take the document",
    text: "Read it on the page, copy it or download it as a PDF. It is saved to your library, ready when you need it again.",
    visual: <DoneMini />,
  },
];

export default function HowItWorks() {
  return (
    <section id="how" aria-labelledby="how-heading" className="scroll-mt-16">
      <div className="mx-auto max-w-[1200px] px-6 py-20 lg:py-28">
        <Reveal>
          <h2
            id="how-heading"
            className="max-w-2xl font-serif text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl"
          >
            From a few lines to a finished draft
          </h2>
        </Reveal>
        <ol className="mt-14 grid gap-12 lg:grid-cols-3 lg:gap-10">
          {STEPS.map((step, index) => (
            <Reveal as="li" key={step.n} delay={index * 140} className="flex min-w-0 flex-col">
              <span className="font-serif text-lg text-ink-2">{step.n}</span>
              <h3 className="mt-2 text-xl font-medium text-ink">{step.title}</h3>
              <p className="mt-3 text-base leading-7 text-ink-2">{step.text}</p>
              <div className="mt-6 flex-1 transition-transform duration-300 ease-out hover:-translate-y-1 [&>.card]:h-full">
                {step.visual}
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
