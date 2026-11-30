type Tone = "info" | "warn" | "danger";

interface Props {
  tone?: Tone;
  title?: string;
  /** A link or button shown after the message. */
  action?: React.ReactNode;
  children: React.ReactNode;
}

const TONE: Record<Tone, string> = {
  info: "border-line text-ink-2",
  warn: "border-warn/30 text-warn",
  danger: "border-danger/30 text-danger",
};

/** An inline notice. Danger is announced at once (alert); the others politely (status). */
export default function Banner({ tone = "info", title, action, children }: Props) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`card flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-sm leading-6 ${TONE[tone]}`}
    >
      <p className="min-w-0 flex-1">
        {title && <span className="font-medium">{title} </span>}
        {children}
      </p>
      {action}
    </div>
  );
}
