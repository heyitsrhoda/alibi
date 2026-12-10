"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { getSiteUrl } from "@/lib/site-url";
import { getSupabase, type Game, type Player } from "@/lib/supabase";

type Props = { gameId: string; playerId: string; token: string | null };
type Secret = { is_killer: boolean; killer_instruction: string | null };

export function PlayerView({ gameId, playerId, token }: Props) {
  const [game, setGame] = useState<Game | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [interrogated, setInterrogated] = useState<Set<string>>(new Set());
  const [secret, setSecret] = useState<Secret | null>(null);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    const [{ data: g }, { data: ps }, { data: ints }] = await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
      supabase.from("players").select("*").eq("game_id", gameId).order("created_at"),
      supabase.from("interrogations").select("suspect_id").eq("detective_id", playerId),
    ]);
    if (g) setGame(g as Game);
    setPlayers((ps ?? []) as Player[]);
    setInterrogated(new Set((ints ?? []).map((i) => i.suspect_id as string)));
  }, [gameId, playerId]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`phone:${gameId}:${playerId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "games", filter: `id=eq.${gameId}` },
        (payload) => {
          const next = payload.new as Game;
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
    return () => {
      supabase.removeChannel(channel);
    };
  }, [gameId, playerId, load]);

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
  return <DetectiveView me={me} suspects={suspects} interrogated={interrogated} />;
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
    </div>
  );
}

// ------------------------------------------------------------------ detective

function DetectiveView({
  me,
  suspects,
  interrogated,
}: {
  me: Player;
  suspects: Player[];
  interrogated: Set<string>;
}) {
  const [note, setNote] = useState(false);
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
          Case file · {interrogated.size}/{suspects.length} interrogated
        </h2>
        <ul className="mt-3 space-y-2">
          {suspects.map((s) => {
            const done = interrogated.has(s.id);
            return (
              <li
                key={s.id}
                className={`flex items-center gap-4 rounded-lg border p-4 ${
                  done ? "border-blood/60 bg-blood-dark/30" : "border-paper/10 bg-paper/[0.04]"
                }`}
              >
                <span className="text-2xl" aria-hidden>
                  {done ? "📂" : "🔒"}
                </span>
                <div>
                  <p className="font-type text-lg text-paper">{s.name}</p>
                  <p className="text-sm text-muted">{done ? "Interrogated" : "Not yet interrogated"}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <button
        onClick={() => setNote(true)}
        className="w-full rounded-md bg-blood py-5 font-type text-2xl uppercase tracking-[0.2em] text-paper shadow-[0_0_40px_rgba(226,75,74,0.35)] active:scale-[0.98]"
      >
        📷 Scan a suspect
      </button>
      {note && <p className="text-center text-sm text-muted">The scanner opens in the next update.</p>}
    </div>
  );
}
