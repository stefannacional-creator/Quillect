interface Props {
  message?: string;
}

export default function LoadingState({ message }: Props) {
  return (
    <div className="flex items-center gap-3 text-ink-2" role="status">
      <span className="live-dot h-2 w-2 shrink-0 rounded-full bg-accent" />
      {message && <span className="text-sm">{message}</span>}
    </div>
  );
}
