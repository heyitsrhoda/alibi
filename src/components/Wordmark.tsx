export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-type tracking-[0.25em] text-paper ${className}`}>
      ALIB<span className="text-blood">I</span>
    </span>
  );
}
