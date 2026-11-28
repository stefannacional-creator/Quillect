export default function OrDivider({ children }: { children: string }) {
  return (
    <div className="my-6 flex items-center gap-3">
      <div className="h-px flex-1 bg-border" />
      <span className="text-xs font-medium text-subtle">{children}</span>
      <div className="h-px flex-1 bg-border" />
    </div>
  );
}
