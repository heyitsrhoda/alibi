"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useRef, useState } from "react";
import { InterrogationResult } from "@/components/InterrogationResult";
import { RevealSequence } from "@/components/RevealSequence";
import { Scanner } from "@/components/Scanner";
import { authHeaders, interrogate, type SuspectContact } from "@/lib/player-session";
import { fetchResults, type Results } from "@/lib/results";
import { MIN_INTERROGATIONS_TO_VOTE, parseScan } from "@/lib/rules";
import { getSiteUrl } from "@/lib/site-url";
import { getSupabase, type Game, type Player } from "@/lib/supabase";

type Props = { gameId: string; playerId: string; token: string | null };
type Secret = { is_killer: boolean; killer_instruction: string | null };

export function PlayerView({ gameId, playerId, token }: Props) {
  const [game, setGame] = useState<Game | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [interrogated, setInterrogated] = useState<Set<string>>(new Set());
  const [secret, setSecret] = useState<Secret | null>(null);
  const [myVote, setMyVote] = useState<string | null>(null);
  // Killer reveal: animate only if this phone saw the game while it was active.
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

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [{ data: g }, { data: ps }, { data: ints }, { data: vote }] = await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
      supabase.from("players").select("*").eq("game_id", gameId).order("created_at"),
      supabase.from("interrogations").select("suspect_id").eq("detective_id", playerId),
      supabase.from("votes").select("suspect_id").eq("voter_id", playerId).maybeSingle(),
    ]);
    if (g?.status === "active") sawActive.current = true;
    if (g?.status === "revealed") loadResults();
    if (g) setGame(g as Game);
    setMyVote(vote?.suspect_id ?? null);
    setPlayers((ps ?? []) as Player[]);
    setInterrogated(new Set((ints ?? []).map((i) => i.suspect_id as string)));
  }, [gameId, playerId, loadResults]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`phone:${gameId}:${playerId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => {
          const next = payload.new as Game;
          if (next.status === "active") sawActive.current = true;
          if (next.status === "revealed") {
            if (sawActive.current) setAnimateKiller(true);
            sawActive.current = false;
            loadResults();
          }
          setGame(next);
          if (next.status === "active") load(); // pick up roles + scripts in one go
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const row = payload.new as Player;
          if (!row?.id) return;
          setPlayers((prev) => {
            const i = prev.findIndex((p) => p.id === row.id);
            if (i === -1) return [...prev, row];
            const copy = [...prev];
            copy[i] = row;
            return copy;
          });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "interrogations",
          filter: `detective_id=eq.${playerId}`,
        },
        (payload) =>
          setInterrogated((prev) => new Set(prev).add((payload.new as { suspect_id: string }).suspect_id)),
      )
      .subscribe((status) => {
        // (Re)load after the socket is live so no update slips between fetch and subscribe.
        if (status === "SUBSCRIBED") load();
      });
    const initial = setTimeout(load, 0); // don't wait for the socket to show data
    return () => {
      clearTimeout(initial);
      supabase.removeChannel(channel);
    };
  }, [gameId, playerId, load, loadResults]);

  const me = players.find((p) => p.id === playerId);
  const active = game?.status === "active";
  const isSuspect = active && me?.role === "suspect";

  // Ask the server (with this device's token) whether we're the killer.
  useEffect(() => {
    if (!isSuspect || !token) return;
    let cancelled = false;
    fetch(`/api/games/${gameId}/me`, { headers: { "x-player-id": playerId, "x-player-token": token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => !cancelled && d && setSecret(d))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isSuspect, gameId, playerId, token]);

  if (!game || !me) {
    return <p className="mt-16 text-center font-type text-muted">Pulling the case file…</p>;
  }

  if (game.status === "revealed") {
    return (
      <div className="mt-6">
        <RevealSequence
          killerName={results?.killer.name ?? null}
          ending={game.ending ?? ""}
          animate={animateKiller}
          size="phone"
        >
          <PhoneVerdict gameId={gameId} me={me} myVote={myVote} players={players} results={results} />
        </RevealSequence>
      </div>
    );
  }

  if (!active) {
    return (
      <div className="pop-in mt-16 rounded-lg border border-blood/50 bg-blood-dark/20 p-8 text-center">
        <p className="font-type text-sm uppercase tracking-[0.2em] text-blood">Statement on file</p>
        <h1 className="mt-4 font-type text-3xl text-paper">You&apos;re in the building, {me.name}.</h1>
        <p className="mt-4 text-muted">
          {game.status === "starting"
            ? "The case is being written right now. Any second…"
            : "Look up at the screen. Your role is coming. Keep this page open, and trust no one."}
        </p>
        {game.status === "starting" && (
          <p className="mt-6 animate-pulse font-type text-blood">Assigning roles…</p>
        )}
      </div>
    );
  }

  if (isSuspect) return <SuspectView gameId={gameId} me={me} secret={secret} />;

  const suspects = players.filter((p) => p.role === "suspect");
  return (
    <DetectiveView
      gameId={gameId}
      me={me}
      token={token}
      suspects={suspects}
      interrogated={interrogated}
      onInterrogated={(id) => setInterrogated((prev) => new Set(prev).add(id))}
      myVote={myVote}
      onVoted={setMyVote}
    />
  );
}

// ------------------------------------------------------------------ suspect

function RoleBadge({ children }: { children: React.ReactNode }) {
  return (
    <div className="badge-pulse inline-block rounded-md border-2 border-blood bg-blood-dark/60 px-4 py-2 font-type text-lg uppercase tracking-[0.2em] text-paper">
      {children}
    </div>
  );
}

function Card({ label, children, tone = "default" }: { label: string; children: React.ReactNode; tone?: "default" | "red" }) {
  return (
    <section
      className={`rounded-lg border p-5 ${
        tone === "red" ? "border-blood bg-blood-dark/40" : "border-paper/10 bg-paper/[0.04]"
      }`}
    >
      <h2 className="font-type text-xs uppercase tracking-[0.2em] text-blood">{label}</h2>
      <div className="mt-2 leading-relaxed text-paper">{children}</div>
    </section>
  );
}

function SuspectView({ gameId, me, secret }: { gameId: string; me: Player; secret: Secret | null }) {
  const [qrUrl, setQrUrl] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQrUrl(`${getSiteUrl()}/scan/${gameId}/${me.id}?code=${me.code}`), 0);
    return () => clearTimeout(t);
  }, [gameId, me.id, me.code]);

  return (
    <div className="pop-in mt-8 space-y-4">
      <div className="text-center">
        <RoleBadge>You are a suspect</RoleBadge>
        <h1 className="mt-4 font-type text-4xl text-paper">{me.name}</h1>
      </div>

      {secret?.is_killer && (
        <Card label="Top secret" tone="red">
          <p className="font-type text-xl">🔪 You are the killer. Don&apos;t get caught.</p>
          {secret.killer_instruction && (
            <p className="mt-3 text-sm">
              <span className="text-blood">Dodge this question at all costs:</span> &ldquo;
              {secret.killer_instruction}&rdquo;
            </p>
          )}
        </Card>
      )}

      <Card label="Your character">
        <p>{me.character}</p>
        {me.alibi && (
          <p className="mt-3 text-sm text-muted">
            <span className="text-paper/80">Your alibi:</span> {me.alibi}
          </p>
        )}
      </Card>

      <Card label="When asked “Where were you?”">
        <p className="font-type text-lg">&ldquo;{me.line}&rdquo;</p>
      </Card>

      <Card label="Your secret clue">
        <p className="text-sm text-muted">Only reveal it if a detective asks something like:</p>
        <p className="mt-1 italic">&ldquo;{me.trigger_question}&rdquo;</p>
        <p className="mt-3 border-t border-paper/10 pt-3">{me.clue}</p>
      </Card>

      <Card label="Your networking task">
        <p>{me.task}</p>
      </Card>

      <section className="rounded-lg border border-paper/10 bg-paper/[0.04] p-6 text-center">
        <h2 className="font-type text-sm uppercase tracking-[0.15em] text-paper">
          Detectives: scan me after you interrogate me
        </h2>
        <div className="mx-auto mt-4 w-fit rounded-lg bg-paper p-4">
          {qrUrl ? (
            <QRCodeSVG value={qrUrl} size={240} bgColor="#F1EFE8" fgColor="#0B0B0B" level="M" />
          ) : (
            <div className="h-[240px] w-[240px]" />
          )}
        </div>
        <p className="mt-4 font-type text-xs uppercase tracking-[0.2em] text-muted">Your code</p>
        <p className="font-type text-6xl tracking-[0.3em] text-paper">{me.code}</p>
      </section>

      <MetLink gameId={gameId} />
    </div>
  );
}

// ------------------------------------------------------------------ detective

function MetLink({ gameId }: { gameId: string }) {
  return (
    <Link
      href={`/join/${gameId}/met`}
      className="block rounded-lg border border-paper/15 bg-paper/[0.04] p-4 text-center font-type uppercase tracking-[0.15em] text-paper transition hover:border-blood"
    >
      🤝 People you met tonight →
    </Link>
  );
}

type Mode = { kind: "case" } | { kind: "scan" } | { kind: "result"; suspect: SuspectContact; already: boolean } | { kind: "vote" };

function DetectiveView({
  gameId,
  me,
  token,
  suspects,
  interrogated,
  onInterrogated,
  myVote,
  onVoted,
}: {
  gameId: string;
  me: Player;
  token: string | null;
  suspects: Player[];
  interrogated: Set<string>;
  onInterrogated: (suspectId: string) => void;
  myVote: string | null;
  onVoted: (suspectId: string) => void;
}) {
  const [mode, setMode] = useState<Mode>({ kind: "case" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const go = (m: Mode) => {
    setError(null);
    setMode(m);
    window.scrollTo({ top: 0 });
  };

  async function log(body: { suspect_id?: string; code: string }) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await interrogate(gameId, me.id, token, body);
    setBusy(false);
    if ("error" in r) return setError(r.error);
    onInterrogated(r.suspect.id);
    go({ kind: "result", suspect: r.suspect, already: r.already });
  }

  function onScan(text: string) {
    const parsed = parseScan(text, gameId);
    if ("error" in parsed) return setError(parsed.error);
    log(parsed);
  }

  const back = (
    <button onClick={() => go({ kind: "case" })} className="font-type text-sm uppercase tracking-[0.15em] text-muted">
      ← Case file
    </button>
  );

  if (mode.kind === "scan") {
    return (
      <div className="mt-6 space-y-4">
        {back}
        <h1 className="font-type text-3xl text-paper">Scan a suspect</h1>
        <Scanner onScan={onScan} onCode={(code) => log({ code })} busy={busy} error={error} />
      </div>
    );
  }

  if (mode.kind === "result") {
    return (
      <div className="mt-6 space-y-6">
        {back}
        <InterrogationResult gameId={gameId} suspect={mode.suspect} already={mode.already} />
        <button
          onClick={() => go({ kind: "case" })}
          className="w-full rounded-md border border-paper/20 py-4 font-type uppercase tracking-[0.2em] text-paper"
        >
          Back to case file
        </button>
      </div>
    );
  }

  if (mode.kind === "vote") {
    return (
      <VoteView
        gameId={gameId}
        me={me}
        token={token}
        suspects={suspects}
        myVote={myVote}
        onVoted={(id) => {
          onVoted(id);
          go({ kind: "case" });
        }}
        back={back}
      />
    );
  }

  const done = suspects.filter((s) => interrogated.has(s.id)).length;
  const canVote = done >= MIN_INTERROGATIONS_TO_VOTE;
  const votedFor = suspects.find((s) => s.id === myVote);

  return (
    <div className="pop-in mt-8 space-y-6">
      <div className="text-center">
        <RoleBadge>You are a detective</RoleBadge>
        <h1 className="mt-4 font-type text-4xl text-paper">{me.name}</h1>
        <p className="mt-2 text-sm text-muted">
          Find each suspect in the room, interrogate them, then scan their code.
        </p>
      </div>

      <section>
        <h2 className="font-type text-sm uppercase tracking-[0.2em] text-blood">
          Case file · {done}/{suspects.length} interrogated
        </h2>
        <ul className="mt-3 space-y-2">
          {suspects.map((s) => {
            const unlocked = interrogated.has(s.id);
            const inner = (
              <>
                <span className="text-2xl" aria-hidden>
                  {unlocked ? "🔓" : "🔒"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-type text-lg text-paper">{s.name}</p>
                  <p className={`text-sm ${unlocked ? "text-blood" : "text-muted"}`}>
                    {unlocked ? "Clue unlocked" : "Not yet interrogated"}
                  </p>
                </div>
                {unlocked && <span className="text-muted" aria-hidden>›</span>}
              </>
            );
            return (
              <li key={s.id}>
                {unlocked ? (
                  <button
                    onClick={() => go({ kind: "result", suspect: s, already: true })}
                    className="flex w-full items-center gap-4 rounded-lg border border-blood/60 bg-blood-dark/30 p-4 text-left"
                  >
                    {inner}
                  </button>
                ) : (
                  <div className="flex items-center gap-4 rounded-lg border border-paper/10 bg-paper/[0.04] p-4">{inner}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <button
        onClick={() => go({ kind: "scan" })}
        className="w-full rounded-md bg-blood py-5 font-type text-2xl uppercase tracking-[0.2em] text-paper shadow-[0_0_40px_rgba(226,75,74,0.35)] active:scale-[0.98]"
      >
        📷 Scan a suspect
      </button>

      {canVote ? (
        <button
          onClick={() => go({ kind: "vote" })}
          className="w-full rounded-md border-2 border-blood py-4 font-type text-xl uppercase tracking-[0.2em] text-paper active:scale-[0.98]"
        >
          {votedFor ? `🗳️ Your vote: ${votedFor.name} · change` : "🗳️ Vote for the killer"}
        </button>
      ) : (
        <p className="text-center text-sm text-muted">
          Interrogate {MIN_INTERROGATIONS_TO_VOTE - done} more suspect{MIN_INTERROGATIONS_TO_VOTE - done === 1 ? "" : "s"} to
          unlock voting.
        </p>
      )}

      <MetLink gameId={gameId} />
    </div>
  );
}

function VoteView({
  gameId,
  me,
  token,
  suspects,
  myVote,
  onVoted,
  back,
}: {
  gameId: string;
  me: Player;
  token: string | null;
  suspects: Player[];
  myVote: string | null;
  onVoted: (id: string) => void;
  back: React.ReactNode;
}) {
  const [choice, setChoice] = useState<string | null>(myVote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!choice) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/games/${gameId}/vote`, {
        method: "POST",
        headers: authHeaders(me.id, token),
        body: JSON.stringify({ suspect_id: choice }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onVoted(choice);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't save your vote.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      {back}
      <div>
        <h1 className="font-type text-3xl text-paper">Who killed the Wi-Fi?</h1>
        <p className="mt-1 text-sm text-muted">One vote. You can change it until the reveal.</p>
      </div>
      <ul className="space-y-2" role="radiogroup" aria-label="Suspects">
        {suspects.map((s) => {
          const selected = choice === s.id;
          return (
            <li key={s.id}>
              <button
                role="radio"
                aria-checked={selected}
                onClick={() => setChoice(s.id)}
                className={`flex w-full items-center justify-between rounded-lg border p-4 text-left transition ${
                  selected ? "border-blood bg-blood-dark/50" : "border-paper/10 bg-paper/[0.04]"
                }`}
              >
                <span className="font-type text-xl text-paper">{s.name}</span>
                <span aria-hidden className="text-xl">{selected ? "🔪" : ""}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="text-center text-sm text-blood">{error}</p>}
      <button
        onClick={submit}
        disabled={!choice || busy || choice === myVote}
        className="w-full rounded-md bg-blood py-5 font-type text-xl uppercase tracking-[0.2em] text-paper disabled:opacity-50"
      >
        {busy ? "Filing…" : myVote ? (choice === myVote ? "Vote saved" : "Change my vote") : "Accuse"}
      </button>
    </div>
  );
}

// ------------------------------------------------------------------ reveal (phone)

function PhoneVerdict({
  gameId,
  me,
  myVote,
  players,
  results,
}: {
  gameId: string;
  me: Player;
  myVote: string | null;
  players: Player[];
  results: Results | null;
}) {
  if (!results) return <p className="animate-pulse font-type text-muted">Tallying the votes…</p>;

  const isKiller = results.killer.id === me.id;
  const accused = players.find((p) => p.id === myVote);
  let personal: string;
  if (isKiller) personal = results.solved ? "Busted. The room caught you. 🔪" : "You got away with it. 😈";
  else if (me.role === "suspect") personal = "You were innocent all along. Probably.";
  else if (!myVote) personal = "You didn't vote this time. The killer thanks you.";
  else if (myVote === results.killer.id) personal = "🎯 You guessed right, detective!";
  else personal = `You accused ${accused?.name ?? "someone else"}. Wrong suspect!`;

  return (
    <div className="space-y-5 text-center">
      <p className="rounded-lg border-2 border-blood bg-blood-dark/30 p-4 font-type text-xl text-paper">{personal}</p>
      <p className="text-sm text-muted">
        {results.solved ? "The room solved it" : "The killer got away"}
        {results.detectives > 0 &&
          ` · ${results.correct} of ${results.detectives} ${results.detectives === 1 ? "detective" : "detectives"} guessed right`}
      </p>
      <MetLink gameId={gameId} />
    </div>
  );
}
