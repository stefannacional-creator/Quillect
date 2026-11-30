import PenStroke from "@/components/landing/PenStroke";
import ProductPreview from "@/components/landing/ProductPreview";
import { Cta, SignInHint } from "@/components/landing/SessionProvider";

export default function Hero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="mx-auto max-w-[1200px] px-6 pb-20 pt-14 sm:pt-20 lg:pb-28"
    >
      <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div>
          <p className="text-sm font-medium text-ink-2">Long documents, drafted for you</p>
          <h1
            id="hero-heading"
            className="mt-5 text-balance font-serif text-[2.5rem] font-medium leading-[1.06] tracking-tight text-ink sm:text-6xl"
          >
            <span className="block">Write the brief.</span>
            Get the finished{" "}
            <span className="relative whitespace-nowrap">
              document
              <PenStroke className="-bottom-2.5 h-3 sm:-bottom-3 sm:h-3.5" />
            </span>
            .
          </h1>
          <p className="mt-7 max-w-lg text-lg leading-8 text-ink-2">
            Quillect plans the outline, writes every section and hands you a PDF you can send.
            You stay the editor.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Cta />
            <a
              href="#how"
              className="text-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:decoration-accent"
            >
              See how it works
            </a>
          </div>
          <p className="mt-5 text-sm text-ink-2">Free to start. No card needed.</p>
          <SignInHint className="mt-1 text-sm text-ink-2" />
        </div>

        <ProductPreview />
      </div>
    </section>
  );
}
