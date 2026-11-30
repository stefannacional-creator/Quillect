import { CONTACT_EMAIL, CONTACT_HREF } from "@/components/landing/contactDetails";
import CopyEmail from "@/components/landing/CopyEmail";
import Reveal from "@/components/landing/Reveal";

export default function Contact() {
  return (
    <section id="contact" aria-labelledby="contact-heading" className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-[1200px] gap-12 px-6 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20 lg:py-28">
        <Reveal>
          <h2
            id="contact-heading"
            className="font-serif text-4xl font-medium leading-tight tracking-tight text-ink sm:text-5xl"
          >
            Get in touch
          </h2>
        </Reveal>
        <Reveal delay={120}>
          <p className="max-w-xl text-lg leading-8 text-ink-2">
            Questions, feedback, or something not working? Write to us.
          </p>
          <a
            href={CONTACT_HREF}
            className="mt-6 inline-block break-all font-serif text-2xl font-medium tracking-tight text-ink underline decoration-line-strong decoration-1 underline-offset-8 transition-colors duration-200 hover:decoration-accent sm:text-3xl"
          >
            {CONTACT_EMAIL}
          </a>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href={CONTACT_HREF} className="btn-primary px-5 py-2.5 text-sm">
              Send an email
            </a>
            <CopyEmail />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
