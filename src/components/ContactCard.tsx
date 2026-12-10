import { safeLinkedIn } from "@/lib/rules";

export function LinkedInButton({ url, compact = false }: { url: string | null | undefined; compact?: boolean }) {
  const href = safeLinkedIn(url);
  if (!href) return <span className="text-sm text-muted">No LinkedIn shared</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center gap-2 rounded-md bg-[#0A66C2] font-semibold text-white transition hover:bg-[#004182] ${
        compact ? "px-4 py-2 text-sm" : "w-full px-5 py-3.5 text-base"
      }`}
    >
      <span aria-hidden className="rounded-sm bg-white px-1 text-xs font-bold leading-4 text-[#0A66C2]">
        in
      </span>
      {compact ? "Connect" : "Connect on LinkedIn"}
    </a>
  );
}

export function ContactCard({
  name,
  what_i_do,
  fun_fact,
  linkedin_url,
}: {
  name: string;
  what_i_do: string | null;
  fun_fact?: string | null;
  linkedin_url: string | null;
}) {
  return (
    <section className="rounded-lg border border-paper/15 bg-paper/[0.05] p-5">
      <p className="font-type text-xs uppercase tracking-[0.2em] text-muted">Contact card</p>
      <h3 className="mt-2 font-type text-2xl text-paper">{name}</h3>
      {what_i_do && <p className="mt-1 text-paper/90">{what_i_do}</p>}
      {fun_fact && (
        <p className="mt-3 text-sm text-muted">
          <span className="text-paper/70">Fun fact:</span> {fun_fact}
        </p>
      )}
      <div className="mt-4">
        <LinkedInButton url={linkedin_url} />
      </div>
    </section>
  );
}
