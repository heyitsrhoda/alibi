"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { LinkedInButton } from "@/components/ContactCard";
import { Wordmark } from "@/components/Wordmark";
import { getSession } from "@/lib/player-session";
import { getSupabase } from "@/lib/supabase";

type Person = { id: string; name: string; what_i_do: string | null; linkedin_url: string | null };
type Interrogation = { detective_id: string; suspect_id: string; created_at: string };

export function MetClient({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [state, setState] = useState<"loading" | "nosession" | "ready">("loading");
  const [role, setRole] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [myId, setMyId] = useState<string | null>(null);

  const load = useCallback(
    async (playerId: string) => {
      const supabase = getSupabase();
      const [{ data: me }, { data: ints }] = await Promise.all([
        supabase.from("players").select("id,role").eq("id", playerId).maybeSingle(),
        supabase
          .from("interrogations")
          .select("detective_id,suspect_id,created_at")
          .eq("game_id", gameId)
          .or(`detective_id.eq.${playerId},suspect_id.eq.${playerId}`)
          .order("created_at", { ascending: false }),
      ]);
      if (!me) return setState("nosession");
      setRole(me.role);
      const otherIds = ((ints ?? []) as Interrogation[]).map((i) =>
        i.detective_id === playerId ? i.suspect_id : i.detective_id,
      );
      if (otherIds.length === 0) {
        setPeople([]);
      } else {
        const { data: ps } = await supabase
          .from("players")
          .select("id,name,what_i_do,linkedin_url")
          .in("id", otherIds);
        const byId = new Map((ps ?? []).map((p) => [p.id, p as Person]));
        setPeople(otherIds.map((id) => byId.get(id)).filter((p): p is Person => !!p));
      }
      setState("ready");
    },
    [gameId],
  );

  useEffect(() => {
    const session = getSession(gameId);
    if (!session) {
      const t = setTimeout(() => setState("nosession"), 0);
      return () => clearTimeout(t);
    }
    const playerId = session.playerId;
    const t = setTimeout(() => setMyId(playerId), 0);

    const supabase = getSupabase();
    const channel = supabase
      .channel(`met:${gameId}:${playerId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "interrogations", filter: `game_id=eq.${gameId}` },
        (payload) => {
          const i = payload.new as Interrogation;
          if (i.detective_id === playerId || i.suspect_id === playerId) load(playerId);
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") load(playerId);
      });
    const initial = setTimeout(() => load(playerId), 0);
    return () => {
      clearTimeout(initial);
      clearTimeout(t);
      supabase.removeChannel(channel);
    };
  }, [gameId, load]);

  const isSuspect = role === "suspect";

  return (
    <main className="noir-bg flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between">
          <Wordmark className="text-2xl" />
          <Link href={`/join/${gameId}`} className="font-type text-sm uppercase tracking-[0.15em] text-muted">
            ← {isSuspect ? "My file" : "Case file"}
          </Link>
        </div>

        <h1 className="mt-8 font-type text-4xl text-paper">People you met tonight</h1>
        <p className="mt-2 text-sm text-muted">
          {isSuspect
            ? "The detectives who interrogated you. Say hi properly."
            : "The suspects you interrogated. Don't let the connection go cold."}
        </p>

        {state === "loading" && <p className="mt-10 text-center font-type text-muted">Pulling the files…</p>}

        {state === "nosession" && (
          <p className="mt-10 text-center text-muted">
            We don&apos;t know who you are on this phone.{" "}
            <Link href={`/join/${gameId}`} className="text-blood underline">
              Join the game
            </Link>{" "}
            first.
          </p>
        )}

        {state === "ready" && people.length === 0 && (
          <p className="mt-10 rounded-lg border border-paper/10 p-6 text-center text-muted">
            {isSuspect
              ? "No detectives have cracked you yet. Look mysterious."
              : "No interrogations yet. Go scan a suspect!"}
          </p>
        )}

        {state === "ready" && people.length > 0 && (
          <ul className="mt-6 space-y-3">
            {people.map((p) => (
              <li
                key={p.id}
                className="pop-in flex items-center gap-4 rounded-lg border border-paper/10 bg-paper/[0.04] p-4"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-type text-xl text-paper">
                    {p.name}
                    {p.id === myId ? " (you)" : ""}
                  </p>
                  <p className="truncate text-sm text-muted">{p.what_i_do || "Keeps their job a mystery"}</p>
                </div>
                <LinkedInButton url={p.linkedin_url} gameId={gameId} targetId={p.id} compact />
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
