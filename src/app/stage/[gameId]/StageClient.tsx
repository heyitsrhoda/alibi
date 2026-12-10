"use client";

import { QRCodeSVG } from "qrcode.react";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IncidentBadge } from "@/components/IncidentBadge";
import { Typewriter } from "@/components/Typewriter";
import { Wordmark } from "@/components/Wordmark";
import { getSiteUrl } from "@/lib/site-url";
import { getSupabase, type Game, type Player } from "@/lib/supabase";

type StagePlayer = Pick<Player, "id" | "name" | "role" | "character">;

function streetAddress(location: string) {
  // "135 Madison Avenue, 8th Floor, New York" -> "135 Madison Avenue, 8th floor"
  const parts = location.split(",").map((s) => s.trim());
  return parts.slice(0, 2).join(", ").replace(/Floor/, "floor");
}

export function StageClient({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [game, setGame] = useState<Game | null>(null);
  const [players, setPlayers] = useState<StagePlayer[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [notFound, setNotFound] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");
  // Play the reveal only if this screen saw the game go live (not on a reload mid-game).
  const sawLobby = useRef(false);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setJoinUrl(`${getSiteUrl()}/join/${gameId}`), 0);
    return () => clearTimeout(t);
  }, [gameId]);

  const upsertPlayer = useCallback((p: StagePlayer) => {
    setPlayers((prev) => {
      const i = prev.findIndex((x) => x.id === p.id);
      if (i === -1) return [...prev, p];
      const copy = [...prev];
      copy[i] = { ...copy[i], ...p };
      return copy;
    });
  }, []);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [{ data: g }, { data: ps }, { data: ints }] = await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
      supabase.from("players").select("id,name,role,character").eq("game_id", gameId).order("created_at"),
      supabase.from("interrogations").select("suspect_id").eq("game_id", gameId),
    ]);
    if (!g) return setNotFound(true);
    if (g.status === "lobby" || g.status === "starting") sawLobby.current = true;
    setGame(g as Game);
    (ps ?? []).forEach((p) => upsertPlayer(p as StagePlayer));
    const c: Record<string, number> = {};
    (ints ?? []).forEach((i) => (c[i.suspect_id] = (c[i.suspect_id] ?? 0) + 1));
    setCounts(c);
  }, [gameId, upsertPlayer]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`stage:${gameId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const row = payload.new as StagePlayer;
          if (row?.id) upsertPlayer(row);
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => {
          const next = payload.new as Game;
          if (next.status === "active" && sawLobby.current) {
            setRevealing(true);
            sawLobby.current = false;
            load();
          }
          if (next.status === "lobby") sawLobby.current = true;
          setGame(next);
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "interrogations", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const id = (payload.new as { suspect_id: string }).suspect_id;
          setCounts((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load();
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, load, upsertPlayer]);

  if (notFound) {
    return (
      <main className="noir-bg flex flex-1 items-center justify-center p-10 text-center">
        <p className="font-type text-3xl text-muted">Case file not found.</p>
      </main>
    );
  }

  const suspects = players.filter((p) => p.role === "suspect");
  const active = game?.status === "active";

  return (
    <main className="noir-bg flex min-h-screen flex-1 flex-col px-8 py-8 lg:px-16 lg:py-12">
      <header className="flex items-center justify-between">
        <Wordmark className="text-3xl lg:text-4xl" />
        <span className="font-type text-lg uppercase tracking-[0.2em] text-muted lg:text-xl">
          {game?.title ?? " "}
        </span>
      </header>

      {!game ? null : active && revealing && suspects.length > 0 ? (
        <Reveal names={suspects.map((s) => s.name)} onDone={() => setRevealing(false)} />
      ) : active ? (
        <SuspectGrid suspects={suspects} counts={counts} joinUrl={joinUrl} />
      ) : (
        <Lobby game={game} players={players} joinUrl={joinUrl} gameId={gameId} />
      )}
    </main>
  );
}

// ------------------------------------------------------------------ lobby

function Lobby({
  game,
  players,
  joinUrl,
  gameId,
}: {
  game: Game;
  players: StagePlayer[];
  joinUrl: string;
  gameId: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const starting = game.status === "starting" || pending;
  const count = players.length;

  const story = useMemo(
    () =>
      `An incident was reported at ${streetAddress(game.location)}. The office Wi-Fi router was found lifeless. The doors are locked. The killer is still in this room.`,
    [game.location],
  );

  async function start() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch(`/api/games/${gameId}/start`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Couldn't start the mystery.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't start the mystery.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <section className="mt-10 grid flex-1 items-center gap-12 lg:grid-cols-[1.35fr_1fr]">
        <div>
          <IncidentBadge size="lg" />
          <Typewriter
            text={story}
            className="mt-10 min-h-[9em] font-type text-3xl leading-snug text-paper md:text-4xl xl:text-5xl"
          />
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

      <section className="mt-10 flex flex-wrap items-end justify-between gap-6 border-t border-paper/10 pt-6">
        <div className="min-w-0 flex-1">
          <p className="font-type text-2xl text-paper xl:text-3xl" aria-live="polite">
            <span className="text-blood">{count}</span> {count === 1 ? "person" : "people"} in the building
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
        </div>

        <div className="flex flex-col items-end gap-2">
          <button
            onClick={start}
            disabled={starting || count === 0}
            className="rounded-md bg-blood px-10 py-5 font-type text-2xl uppercase tracking-[0.2em] text-paper shadow-[0_0_40px_rgba(226,75,74,0.35)] transition hover:bg-[#ef5b5a] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {starting ? "Writing the mystery…" : "Start Mystery"}
          </button>
          {starting && (
            <p className="animate-pulse text-sm text-muted">The AI is casting suspects. This takes ~20 seconds.</p>
          )}
          {error && <p className="text-sm text-blood">{error}</p>}
        </div>
      </section>
    </>
  );
}

// ------------------------------------------------------------------ reveal

function Reveal({ names, onDone }: { names: string[]; onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const intro = "Will the following suspects please stand up...";

  useEffect(() => {
    const INTRO_MS = 3800;
    const EACH_MS = 2200;
    const timers = names.map((_, i) => setTimeout(() => setShown(i + 1), INTRO_MS + i * EACH_MS));
    timers.push(setTimeout(onDone, INTRO_MS + names.length * EACH_MS + 2500));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="flex flex-1 flex-col items-center justify-center py-10 text-center">
      <IncidentBadge size="lg" />
      <Typewriter text={intro} speed={55} className="mt-10 font-type text-4xl text-paper md:text-5xl xl:text-6xl" />
      <ul className="mt-14 flex max-w-6xl flex-wrap justify-center gap-x-14 gap-y-8">
        {names.slice(0, shown).map((n) => (
          <li
            key={n}
            className="pop-in font-type text-6xl uppercase tracking-wider text-blood drop-shadow-[0_0_25px_rgba(226,75,74,0.5)] md:text-7xl xl:text-8xl"
          >
            {n}
          </li>
        ))}
      </ul>
      <button onClick={onDone} className="mt-16 text-sm text-muted underline-offset-4 hover:underline">
        Skip
      </button>
    </section>
  );
}

// ------------------------------------------------------------------ suspect grid

function SuspectGrid({
  suspects,
  counts,
  joinUrl,
}: {
  suspects: StagePlayer[];
  counts: Record<string, number>;
  joinUrl: string;
}) {
  return (
    <section className="mt-10 flex flex-1 flex-col">
      <h1 className="font-type text-4xl text-paper md:text-5xl xl:text-6xl">
        The suspects <span className="text-blood">·</span>{" "}
        <span className="text-muted">find them in the room</span>
      </h1>

      <ul className="mt-10 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {suspects.map((s) => {
          const n = counts[s.id] ?? 0;
          return (
            <li
              key={s.id}
              className="pop-in flex flex-col rounded-xl border border-blood/50 bg-gradient-to-b from-blood-dark/40 to-black/40 p-7"
            >
              <p className="font-type text-xs uppercase tracking-[0.3em] text-blood">Suspect</p>
              <p className="mt-2 font-type text-4xl text-paper xl:text-5xl">{s.name}</p>
              {s.character && <p className="mt-3 line-clamp-3 text-lg text-muted">{s.character}</p>}
              <p className="mt-auto pt-6 font-type text-2xl text-paper">
                <span className="text-blood">{n}</span> {n === 1 ? "interrogation" : "interrogations"}
              </p>
            </li>
          );
        })}
      </ul>

      {joinUrl && (
        <div className="mt-auto flex items-center gap-4 self-end pt-10">
          <p className="text-right text-muted">
            Just arrived?
            <br />
            Scan to join as a detective
          </p>
          <div className="rounded-md bg-paper p-2">
            <QRCodeSVG value={joinUrl} size={96} bgColor="#F1EFE8" fgColor="#0B0B0B" />
          </div>
        </div>
      )}
    </section>
  );
}
