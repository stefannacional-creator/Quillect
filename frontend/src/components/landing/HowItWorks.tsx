import HowDemo from "@/components/landing/HowDemo";
import Reveal from "@/components/landing/Reveal";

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
        <HowDemo />
      </div>
    </section>
  );
}
