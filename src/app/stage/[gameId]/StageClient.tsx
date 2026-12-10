"use client";

import { QRCodeSVG } from "qrcode.react";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IncidentBadge } from "@/components/IncidentBadge";
import { RevealSequence } from "@/components/RevealSequence";
import { Typewriter } from "@/components/Typewriter";
import { Wordmark } from "@/components/Wordmark";
import { fetchResults, type Results } from "@/lib/results";
import { getSiteUrl } from "@/lib/site-url";
import { getSupabase, type Game, type Player } from "@/lib/supabase";

type StagePlayer = Pick<Player, "id" | "name" | "role" | "character" | "is_demo" | "code">;

function streetAddress(location: string) {
  // "135 Madison Avenue, 8th Floor, New York" -> "135 Madison Avenue, 8th floor"
  const parts = location.split(",").map((s) => s.trim());
  return parts.slice(0, 2).join(", ").replace(/Floor/, "floor");
}

export function StageClient({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [game, setGame] = useState<Game | null>(null);
  const [players, setPlayers] = useState<StagePlayer[]>([]);
  const [ints, setInts] = useState<{ detective_id: string; suspect_id: string }[]>([]);
  const [votes, setVotes] = useState<Record<string, string>>({}); // voter_id -> suspect_id
  const [notFound, setNotFound] = useState(false);
  const [joinUrl, setJoinUrl] = useState("");
  // Play the reveal only if this screen saw the game go live (not on a reload mid-game).
  const sawLobby = useRef(false);
  const [revealing, setRevealing] = useState(false);
  // Same idea for the killer reveal: animate only if this screen saw the game while active.
  const sawActive = useRef(false);
  const [animateKiller, setAnimateKiller] = useState(false);
  const [results, setResults] = useState<Results | null>(null);
  const resultsRequested = useRef(false);

  const loadResults = useCallback(() => {
    if (resultsRequested.current) return;
    resultsRequested.current = true;
    fetchResults(gameId).then((r) => {
      if (r) setResults(r);
      else resultsRequested.current = false;
    });
  }, [gameId]);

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
    const [{ data: g }, { data: ps }, { data: is }, { data: vs }] = await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
      supabase.from("players").select("id,name,role,character,is_demo,code").eq("game_id", gameId).order("created_at"),
      supabase.from("interrogations").select("id,detective_id,suspect_id").eq("game_id", gameId),
      supabase.from("votes").select("voter_id,suspect_id").eq("game_id", gameId),
    ]);
    if (!g) return setNotFound(true);
    if (g.status === "lobby" || g.status === "starting") sawLobby.current = true;
    if (g.status === "active") sawActive.current = true;
    if (g.status === "revealed") loadResults();
    setGame(g as Game);
    (ps ?? []).forEach((p) => upsertPlayer(p as StagePlayer));
    setInts(is ?? []);
    setVotes(Object.fromEntries((vs ?? []).map((v) => [v.voter_id, v.suspect_id])));
  }, [gameId, upsertPlayer, loadResults]);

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
          if (next.status === "active") sawActive.current = true;
          if (next.status === "revealed") {
            if (sawActive.current) setAnimateKiller(true);
            sawActive.current = false;
            loadResults();
          }
          setGame(next);
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "interrogations", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const row = payload.new as { id: string; detective_id: string; suspect_id: string };
          setInts((prev) => (prev.some((i) => (i as { id?: string }).id === row.id) ? prev : [...prev, row]));
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "votes", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const row = payload.new as { voter_id?: string; suspect_id?: string };
          if (row?.voter_id && row.suspect_id) setVotes((v) => ({ ...v, [row.voter_id!]: row.suspect_id! }));
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "connects", filter: `game_id=eq.${gameId}` },
        () => setResults((r) => (r ? { ...r, connects: r.connects + 1 } : r)),
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load();
      });
    const initial = setTimeout(load, 0); // don't wait for the socket to show data

    return () => {
      clearTimeout(initial);
      supabase.removeChannel(channel);
    };
  }, [gameId, load, upsertPlayer, loadResults]);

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

      {!game ? null : game.status === "revealed" ? (
        <RevealSequence
          killerName={results?.killer.name ?? null}
          ending={game.ending ?? ""}
          animate={animateKiller}
          size="stage"
        >
          <Verdict results={results} />
        </RevealSequence>
      ) : active && revealing && suspects.length > 0 ? (
        <Reveal names={suspects.map((s) => s.name)} onDone={() => setRevealing(false)} />
      ) : active ? (
        <ActiveBoard
          gameId={gameId}
          suspects={suspects}
          players={players}
          ints={ints}
          votes={votes}
          joinUrl={joinUrl}
        />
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
                {p.is_demo && <span className="ml-2 align-middle text-xs uppercase tracking-wider text-muted">demo</span>}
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

      {!players.some((p) => p.is_demo) && !starting && <DemoButton gameId={gameId} />}
    </>
  );
}

/** Host-only helper, tucked in the corner: fills the room with 8 demo players. */
function DemoButton({ gameId }: { gameId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function add() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/games/${gameId}/demo`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      // Names arrive through Realtime; this button hides once they do.
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't add demo players.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-6 flex items-center gap-3 text-xs">
      <button
        onClick={add}
        disabled={busy}
        className="rounded border border-paper/10 px-2.5 py-1 text-muted/60 transition hover:border-paper/30 hover:text-muted disabled:opacity-50"
      >
        {busy ? "Adding…" : "+ Add demo players"}
      </button>
      {error && <span className="text-blood/80">{error}</span>}
    </div>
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

// ------------------------------------------------------------------ active board

function ActiveBoard({
  gameId,
  suspects,
  players,
  ints,
  votes,
  joinUrl,
}: {
  gameId: string;
  suspects: StagePlayer[];
  players: StagePlayer[];
  ints: { detective_id: string; suspect_id: string }[];
  votes: Record<string, string>;
  joinUrl: string;
}) {
  const counts: Record<string, number> = {};
  const byDetective: Record<string, number> = {};
  for (const i of ints) {
    counts[i.suspect_id] = (counts[i.suspect_id] ?? 0) + 1;
    byDetective[i.detective_id] = (byDetective[i.detective_id] ?? 0) + 1;
  }
  const voteCounts: Record<string, number> = {};
  for (const s of Object.values(votes)) voteCounts[s] = (voteCounts[s] ?? 0) + 1;

  const names = new Map(players.map((p) => [p.id, p.name]));
  const hasDemoDetectives = players.some((p) => p.is_demo && p.role === "detective");
  useDemoSimulation(gameId, hasDemoDetectives);
  const leaders = Object.entries(byDetective)
    .map(([id, n]) => ({ id, name: names.get(id) ?? "Detective", n }))
    .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
    .slice(0, 5);

  return (
    <section className="mt-8 grid flex-1 gap-10 xl:grid-cols-[1.7fr_1fr]">
      <div className="flex flex-col">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="font-type text-4xl text-paper md:text-5xl">
            The suspects <span className="text-blood">·</span> <span className="text-muted">find them in the room</span>
          </h1>
          <RevealButton gameId={gameId} />
        </div>

        <ul className="mt-8 grid gap-5 sm:grid-cols-2">
          {suspects.map((s) => {
            const n = counts[s.id] ?? 0;
            return (
              <li
                key={s.id}
                className="pop-in flex flex-col rounded-xl border border-blood/50 bg-gradient-to-b from-blood-dark/40 to-black/40 p-6"
              >
                <p className="font-type text-xs uppercase tracking-[0.3em] text-blood">Suspect</p>
                <p className="mt-2 font-type text-4xl text-paper">{s.name}</p>
                {s.is_demo && s.code && (
                  <p className="mt-1 text-base text-muted">
                    Demo suspect · code <span className="font-type tracking-[0.2em] text-paper">{s.code}</span>
                  </p>
                )}
                {s.character && <p className="mt-3 line-clamp-2 text-lg text-muted">{s.character}</p>}
                <p className="mt-auto pt-5 font-type text-2xl text-paper">
                  <span className="text-blood">{n}</span> {n === 1 ? "interrogation" : "interrogations"}
                </p>
              </li>
            );
          })}
        </ul>

        {joinUrl && (
          <div className="mt-auto flex items-center gap-4 pt-8">
            <div className="rounded-md bg-paper p-2">
              <QRCodeSVG value={joinUrl} size={88} bgColor="#F1EFE8" fgColor="#0B0B0B" />
            </div>
            <p className="text-muted">
              Just arrived?
              <br />
              Scan to join as a detective
            </p>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-8">
        <VoteChart suspects={suspects} voteCounts={voteCounts} />
        <Leaderboard leaders={leaders} />
      </aside>
    </section>
  );
}

/** Single-series horizontal bars, fixed suspect order so bars don't jump around on the projector. */
function VoteChart({ suspects, voteCounts }: { suspects: StagePlayer[]; voteCounts: Record<string, number> }) {
  const total = Object.values(voteCounts).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...Object.values(voteCounts));
  return (
    <section className="rounded-xl border border-paper/10 bg-paper/[0.03] p-6">
      <div className="flex items-baseline justify-between">
        <h2 className="font-type text-2xl text-paper">Votes per suspect</h2>
        <p className="text-lg text-muted">
          {total} {total === 1 ? "vote" : "votes"}
        </p>
      </div>
      <ul className="mt-5 space-y-4" aria-label="Votes per suspect">
        {suspects.map((s) => {
          const n = voteCounts[s.id] ?? 0;
          return (
            <li key={s.id} title={`${s.name}: ${n} ${n === 1 ? "vote" : "votes"}`}>
              <div className="flex items-baseline justify-between text-xl">
                <span className="truncate text-paper">{s.name}</span>
                <span className="font-type tabular-nums text-paper">{n}</span>
              </div>
              <div className="mt-1.5 h-4 w-full rounded-r bg-paper/[0.06]">
                <div
                  className="h-full rounded-r bg-blood transition-[width] duration-700 ease-out"
                  style={{ width: `${(n / max) * 100}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {total === 0 && (
        <p className="mt-4 text-sm text-muted">Detectives can vote after interrogating 2 suspects.</p>
      )}
    </section>
  );
}

function Leaderboard({ leaders }: { leaders: { id: string; name: string; n: number }[] }) {
  return (
    <section className="rounded-xl border border-paper/10 bg-paper/[0.03] p-6">
      <h2 className="font-type text-2xl text-paper">Top detectives</h2>
      <p className="text-sm text-muted">Most suspects interrogated</p>
      {leaders.length === 0 ? (
        <p className="mt-4 text-lg text-muted">No interrogations yet…</p>
      ) : (
        <ol className="mt-4 space-y-2">
          {leaders.map((l, i) => (
            <li key={l.id} className="pop-in flex items-center gap-4 text-xl">
              <span className={`w-8 font-type ${i === 0 ? "text-blood" : "text-muted"}`}>
                {i === 0 ? "🥇" : `${i + 1}.`}
              </span>
              <span className="flex-1 truncate text-paper">{l.name}</span>
              <span className="font-type tabular-nums text-paper">{l.n}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ reveal the killer

function RevealButton({ gameId }: { gameId: string }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reveal() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/games/${gameId}/reveal`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error);
      // The screen switches when Realtime reports status = revealed.
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't reveal. Try again.");
      setBusy(false);
    }
  }

  if (!confirming) {
    return (
      <button
        onClick={() => setConfirming(true)}
        className="rounded-md border-2 border-blood bg-blood-dark/40 px-6 py-3 font-type text-xl uppercase tracking-[0.2em] text-paper transition hover:bg-blood"
      >
        🔪 Reveal the Killer
      </button>
    );
  }
  return (
    <div className="flex flex-col items-end gap-2">
      <p className="text-muted">Voting closes for everyone. Ready?</p>
      <div className="flex gap-2">
        <button
          onClick={() => setConfirming(false)}
          disabled={busy}
          className="rounded-md border border-paper/20 px-5 py-3 font-type uppercase tracking-wider text-muted"
        >
          Not yet
        </button>
        <button
          onClick={reveal}
          disabled={busy}
          className="rounded-md bg-blood px-6 py-3 font-type text-xl uppercase tracking-[0.2em] text-paper disabled:opacity-60"
        >
          {busy ? "Revealing…" : "Reveal now"}
        </button>
      </div>
      {error && <p className="text-sm text-blood">{error}</p>}
    </div>
  );
}

function Verdict({ results }: { results: Results | null }) {
  if (!results) return <p className="animate-pulse font-type text-2xl text-muted">Tallying the votes…</p>;
  const stats = [
    { label: "Conversations", value: results.interrogations },
    { label: "LinkedIn connects", value: results.connects },
    { label: "Players", value: results.players },
  ];
  return (
    <div className="mx-auto max-w-5xl">
      <p className={`font-type text-4xl md:text-5xl ${results.solved ? "text-paper" : "text-blood"}`}>
        {results.solved ? "🕵️ The room solved it" : "The killer got away 😈"}
      </p>
      {results.detectives > 0 && (
        <p className="mt-3 text-2xl text-muted">
          {results.correct} of {results.detectives} {results.detectives === 1 ? "detective" : "detectives"} guessed
          right
        </p>
      )}

      <dl className="mt-10 grid grid-cols-3 gap-5">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col-reverse rounded-xl border border-paper/10 bg-paper/[0.04] px-6 py-7">
            <dt className="mt-2 font-type text-sm uppercase tracking-[0.2em] text-muted">{s.label}</dt>
            <dd className="font-type text-6xl tabular-nums text-paper xl:text-7xl">{s.value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-10 text-xl text-muted">
        Check your phone for <span className="text-paper">People you met tonight</span> and connect before you leave.
      </p>
    </div>
  );
}

/** While the mystery runs, nudge demo detectives (no phones) to interrogate and vote. */
function useDemoSimulation(gameId: string, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/games/${gameId}/demo/tick`, { method: "POST" });
        const data = await res.json();
        if (data.done) stopped = true;
      } catch {}
    };
    const id = setInterval(() => {
      if (stopped) clearInterval(id);
      else tick();
    }, 8000);
    return () => clearInterval(id);
  }, [gameId, enabled]);
}
