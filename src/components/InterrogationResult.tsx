import { ContactCard } from "@/components/ContactCard";
import type { SuspectContact } from "@/lib/player-session";

export function InterrogationResult({
  gameId,
  suspect,
  already,
  title = "Interrogation logged",
}: {
  gameId: string;
  suspect: SuspectContact;
  already?: boolean;
  title?: string;
}) {
  return (
    <div className="pop-in space-y-4">
      <div className="text-center">
        <p className="text-4xl" aria-hidden>
          🕵️
        </p>
        <h1 className="mt-2 font-type text-3xl text-paper">{title}</h1>
        <p className="mt-1 text-sm text-muted">
          {already ? `You already interrogated ${suspect.name}. Here's their file again.` : `You questioned ${suspect.name}.`}
        </p>
      </div>

      <section className="rounded-lg border-2 border-blood bg-blood-dark/30 p-5 shadow-[0_0_30px_rgba(226,75,74,0.25)]">
        <p className="font-type text-xs uppercase tracking-[0.2em] text-blood">Clue unlocked</p>
        <p className="mt-2 text-lg leading-relaxed text-paper">{suspect.clue ?? "They had nothing to say…"}</p>
      </section>

      <ContactCard
        gameId={gameId}
        id={suspect.id}
        name={suspect.name}
        what_i_do={suspect.what_i_do}
        fun_fact={suspect.fun_fact}
        linkedin_url={suspect.linkedin_url}
      />
    </div>
  );
}
