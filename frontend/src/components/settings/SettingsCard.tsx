interface Props {
  /** Used for the heading id, so the section is labelled for screen readers. */
  id: string;
  title: string;
  description?: string;
  danger?: boolean;
  children: React.ReactNode;
}

/** One titled block of the settings page. */
export default function SettingsCard({ id, title, description, danger, children }: Props) {
  return (
    <section
      aria-labelledby={`${id}-heading`}
      className={`card p-6 ${danger ? "border-danger/30" : ""}`}
    >
      <h2
        id={`${id}-heading`}
        className="font-serif text-xl font-medium tracking-tight text-ink"
      >
        {title}
      </h2>
      {description && <p className="mt-1 text-sm leading-6 text-ink-2">{description}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** The result line under a form: an error (announced at once) or a saved message (polite). */
export function FormStatus({ error, message }: { error?: string | null; message?: string | null }) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="text-sm text-ok">
        {message}
      </p>
    );
  }
  return <p role="status" className="sr-only" />;
}
