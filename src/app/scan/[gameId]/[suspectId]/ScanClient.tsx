"use client";

/**
 * Opened when a detective scans a suspect's QR with their phone's own camera app
 * (instead of the in-game scanner). Logs the interrogation, then shows the result.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { InterrogationResult } from "@/components/InterrogationResult";
import { Wordmark } from "@/components/Wordmark";
import { getSession, interrogate, type SuspectContact } from "@/lib/player-session";

export function ScanClient({ params }: { params: Promise<{ gameId: string; suspectId: string }> }) {
  const { gameId, suspectId } = use(params);
  const code = useSearchParams().get("code") ?? "";
  const [result, setResult] = useState<{ suspect: SuspectContact; already: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const session = getSession(gameId);
    if (!session) {
      const t = setTimeout(() => setError("nosession"), 0);
      return () => clearTimeout(t);
    }
    interrogate(gameId, session.playerId, session.token, { suspect_id: suspectId, code }).then((r) => {
      if (cancelled) return;
      if ("error" in r) setError(r.error);
      else setResult(r);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId, suspectId, code]);

  return (
    <main className="noir-bg flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="w-full max-w-md space-y-6">
        <Wordmark className="text-2xl" />

        {!result && !error && <p className="mt-10 text-center font-type text-muted">Logging interrogation…</p>}

        {error === "nosession" ? (
          <div className="mt-10 rounded-lg border border-paper/10 p-6 text-center">
            <p className="text-paper">You need to join this game on this phone before you can interrogate anyone.</p>
            <Link href={`/join/${gameId}`} className="mt-4 inline-block font-type uppercase tracking-wider text-blood">
              Give your statement →
            </Link>
          </div>
        ) : error ? (
          <p role="alert" className="mt-10 rounded-lg border border-blood/60 bg-blood-dark/30 p-6 text-center text-paper">
            {error}
          </p>
        ) : null}

        {result && <InterrogationResult gameId={gameId} suspect={result.suspect} already={result.already} />}

        {(result || (error && error !== "nosession")) && (
          <Link
            href={`/join/${gameId}`}
            className="block w-full rounded-md border border-paper/20 py-4 text-center font-type uppercase tracking-[0.2em] text-paper"
          >
            Back to case file
          </Link>
        )}
      </div>
    </main>
  );
}
