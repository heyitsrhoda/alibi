"use client";

import { QRCodeSVG } from "qrcode.react";
import { use, useEffect, useMemo, useState } from "react";
import { IncidentBadge } from "@/components/IncidentBadge";
import { Typewriter } from "@/components/Typewriter";
import { Wordmark } from "@/components/Wordmark";
import { getSiteUrl } from "@/lib/site-url";
import { getSupabase, type Game, type Player } from "@/lib/supabase";

type Pill = Pick<Player, "id" | "name">;

function streetAddress(location: string) {
  // "135 Madison Avenue, 8th Floor, New York" -> "135 Madison Avenue, 8th floor"
  const parts = location.split(",").map((s) => s.trim());
  return parts.slice(0, 2).join(", ").replace(/Floor/, "floor");
}

export function StageClient({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [game, setGame] = useState<Game | null>(null);
  const [players, setPlayers] = useState<Pill[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setJoinUrl(`${getSiteUrl()}/join/${gameId}`), 0);
    return () => clearTimeout(t);
  }, [gameId]);

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;

    const addPlayer = (p: Pill) =>
      setPlayers((prev) => (prev.some((x) => x.id === p.id) ? prev : [...prev, p]));

    const channel = supabase
      .channel(`stage:${gameId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "players", filter: `game_id=eq.${gameId}` },
        (payload) => addPlayer(payload.new as Pill),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => setGame(payload.new as Game),
      )
      .subscribe();

    (async () => {
      const [{ data: g }, { data: ps }] = await Promise.all([
        supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
        supabase.from("players").select("id,name").eq("game_id", gameId).order("created_at"),
      ]);
      if (cancelled) return;
      if (!g) setNotFound(true);
      else setGame(g as Game);
      (ps ?? []).forEach(addPlayer);
    })();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [gameId]);

  const story = useMemo(() => {
    const where = game ? streetAddress(game.location) : "135 Madison Avenue, 8th floor";
    return `An incident was reported at ${where}. The office Wi-Fi router was found lifeless. The doors are locked. The killer is still in this room.`;
  }, [game]);

  if (notFound) {
    return (
      <main className="noir-bg flex flex-1 items-center justify-center p-10 text-center">
        <p className="font-type text-3xl text-muted">Case file not found.</p>
      </main>
    );
  }

  const count = players.length;

  return (
    <main className="noir-bg flex min-h-screen flex-1 flex-col px-8 py-8 lg:px-16 lg:py-12">
      <header className="flex items-center justify-between">
        <Wordmark className="text-3xl lg:text-4xl" />
        <span className="font-type text-lg uppercase tracking-[0.2em] text-muted lg:text-xl">
          {game?.title ?? " "}
        </span>
      </header>

      <section className="mt-10 grid flex-1 items-center gap-12 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <IncidentBadge size="lg" />
          {game && (
            <Typewriter
              text={story}
              className="mt-10 min-h-[9em] font-type text-3xl leading-snug text-paper md:text-4xl xl:text-5xl"
            />
          )}
        </div>

        <div className="flex flex-col items-center text-center">
          <div className="rounded-xl bg-paper p-5 shadow-[0_0_60px_rgba(226,75,74,0.35)]">
            {joinUrl ? (
              <QRCodeSVG
                value={joinUrl}
                size={360}
                bgColor="#F1EFE8"
                fgColor="#0B0B0B"
                level="M"
                className="h-[260px] w-[260px] md:h-[340px] md:w-[340px] xl:h-[400px] xl:w-[400px]"
              />
            ) : (
              <div className="h-[260px] w-[260px] md:h-[340px] md:w-[340px] xl:h-[400px] xl:w-[400px]" />
            )}
          </div>
          <p className="mt-6 font-type text-3xl uppercase tracking-[0.15em] text-paper xl:text-4xl">
            Scan to enter the building
          </p>
          <p className="mt-2 break-all text-base text-muted">{joinUrl.replace(/^https?:\/\//, "")}</p>
        </div>
      </section>

      <section className="mt-10 border-t border-paper/10 pt-6">
        <p className="font-type text-2xl text-paper xl:text-3xl" aria-live="polite">
          <span className="text-blood">{count}</span>{" "}
          {count === 1 ? "person" : "people"} in the building
        </p>
        <ul className="mt-4 flex flex-wrap gap-3">
          {players.map((p) => (
            <li
              key={p.id}
              className="pop-in rounded-full border border-blood/60 bg-blood-dark/40 px-5 py-2 text-xl text-paper xl:text-2xl"
            >
              {p.name}
            </li>
          ))}
          {count === 0 && <li className="text-xl text-muted">Waiting for the first suspect…</li>}
        </ul>
      </section>
    </main>
  );
}
