/** A grey placeholder block shown while data loads. Pass the size with `className`. */
export default function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <div aria-hidden className={`rounded-control bg-sunken motion-safe:animate-pulse ${className}`} />;
}
