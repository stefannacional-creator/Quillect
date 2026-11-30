import PenStroke from "@/components/landing/PenStroke";
import Reveal from "@/components/landing/Reveal";
import { Cta } from "@/components/landing/SessionProvider";

export default function ClosingCta() {
  return (
    <section aria-labelledby="closing-heading" className="bg-ink text-paper">
      <div className="mx-auto max-w-[1200px] px-6 py-20 lg:py-28">
        <Reveal>
          <h2
            id="closing-heading"
            className="max-w-3xl font-serif text-4xl font-medium leading-tight tracking-tight sm:text-5xl"
          >
            Your next document starts with{" "}
            <span className="relative whitespace-nowrap">
              a brief
              <PenStroke onView delay={500} className="-bottom-2 h-3" />
            </span>
            .
          </h2>
        </Reveal>
        <Reveal delay={150}>
          <p className="mt-6 max-w-lg text-lg leading-8 text-paper/70">
            Write a few lines. Read a finished draft. Free to start, no card needed.
          </p>
        </Reveal>
        <Reveal delay={300} className="mt-9">
          <Cta className="btn bg-paper px-6 py-3 text-base text-ink hover:bg-paper/90" />
        </Reveal>
      </div>
    </section>
  );
}
