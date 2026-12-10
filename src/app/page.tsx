import { IncidentBadge } from "@/components/IncidentBadge";
import { StartGameButton } from "@/components/StartGameButton";
import { Wordmark } from "@/components/Wordmark";

const occasions = [
  { emoji: "🤝", title: "Networking events", body: "Strangers become co-conspirators. Everyone leaves knowing ten new people." },
  { emoji: "🏢", title: "Office parties", body: "Finally find out what accounting does. Then accuse them of murder." },
  { emoji: "🎉", title: "Game night", body: "A fresh AI-written mystery every time, starring your friends." },
];

export default function Home() {
  return (
    <main className="noir-bg flex flex-1 flex-col items-center px-5 pb-16 pt-12 sm:pt-20">
      <IncidentBadge />

      <h1 className="mt-8 text-center">
        <Wordmark className="text-7xl sm:text-9xl" />
      </h1>

      <p className="mt-6 max-w-xl text-center text-lg leading-relaxed text-paper/90 sm:text-2xl">
        The murder mystery that makes networking easy.{" "}
        <span className="font-type text-blood">Everyone&apos;s a suspect.</span>
      </p>

      <section className="mt-12 grid w-full max-w-4xl gap-4 sm:grid-cols-3">
        {occasions.map((o) => (
          <div
            key={o.title}
            className="rounded-lg border border-paper/10 bg-paper/[0.03] p-6 transition hover:border-blood/60"
          >
            <div className="text-4xl" aria-hidden>
              {o.emoji}
            </div>
            <h2 className="mt-4 font-type text-lg uppercase tracking-wider text-paper">{o.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{o.body}</p>
          </div>
        ))}
      </section>

      <p className="mt-12 text-center font-type text-base uppercase tracking-[0.15em] text-muted sm:text-lg">
        No prep. No kits. Ready in 30 seconds.
      </p>

      <div className="mt-6 w-full">
        <StartGameButton />
      </div>

      <footer className="mt-auto pt-16 text-center text-xs text-muted">
        Put the stage page on a projector. Guests join by scanning a QR code. No app, no login.
      </footer>
    </main>
  );
}
