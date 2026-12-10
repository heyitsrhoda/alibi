export function IncidentBadge({ size = "md" }: { size?: "md" | "lg" }) {
  const sizing =
    size === "lg" ? "px-6 py-3 text-xl md:text-2xl" : "px-4 py-1.5 text-xs sm:text-sm";
  return (
    <span
      className={`badge-pulse inline-flex items-center gap-2 rounded-full border border-blood bg-blood-dark/60 font-type uppercase tracking-[0.2em] text-paper ${sizing}`}
    >
      <span aria-hidden>🚨</span> Incident reported
    </span>
  );
}
