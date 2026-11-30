import PenStroke from "@/components/landing/PenStroke";
import ProductPreview from "@/components/landing/ProductPreview";
import { Cta, SignInHint } from "@/components/landing/SessionProvider";

/** Start time (ms) for one step of the entrance, as a CSS variable. */
const at = (ms: number): React.CSSProperties => ({ ["--d" as string]: `${ms}ms` });

/**
 * The page builds itself in a fixed order: eyebrow, the two lines of the headline, the pen stroke
 * under the last word, the lead, the buttons, then the preview, which writes its own report.
 * CSS only, so it starts at once and needs no JavaScript.
 */
export default function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="mx-auto max-w-[1200px] px-6 pb-20 pt-14 sm:pt-20 lg:pb-28"
    >
      <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <p className="reveal-up text-sm font-medium text-ink-2" style={at(0)}>
            Long documents, drafted for you
          </p>
          <h1
            id="hero-heading"
            className="mt-5 text-balance font-serif text-[2.5rem] font-medium leading-[1.06] tracking-tight text-ink sm:text-6xl"
          >
            <span className="reveal-up block" style={at(120)}>
              Write the brief.
            </span>
            <span className="reveal-up block" style={at(280)}>
              Get the finished{" "}
              <span className="relative whitespace-nowrap">
                document
                <PenStroke delay={950} className="-bottom-2.5 h-3 sm:-bottom-3 sm:h-3.5" />
              </span>
              .
            </span>
          </h1>
          <p className="reveal-up mt-7 max-w-lg text-lg leading-8 text-ink-2" style={at(520)}>
            Quillect plans the outline, writes every section and hands you a PDF you can send.
            You stay the editor.
          </p>

          <div className="reveal-up mt-9 flex flex-wrap items-center gap-x-6 gap-y-4" style={at(680)}>
            <Cta />
            <a
              href="#how"
              className="text-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-200 hover:decoration-accent"
            >
              See how it works
            </a>
          </div>
          <div className="reveal-up" style={at(820)}>
            <p className="mt-5 text-sm text-ink-2">Free to start. No card needed.</p>
            <SignInHint className="mt-1 text-sm text-ink-2" />
          </div>
        </div>

        <ProductPreview />
      </div>
    </section>
  );
}
