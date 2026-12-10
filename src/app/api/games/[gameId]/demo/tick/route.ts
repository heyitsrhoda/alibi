import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const ACTORS_PER_TICK = 2;
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

/**
 * Demo detectives have no phones, so the stage calls this every few seconds while the
 * mystery runs: a couple of demo detectives interrogate a new suspect, then vote (at random,
 * so the chart never leaks who the killer is).
 */
export async function POST(_req: Request, ctx: RouteContext<"/api/games/[gameId]/demo/tick">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();

  const { data: game } = await supabase.from("games").select("status").eq("id", gameId).maybeSingle();
  if (game?.status !== "active") return NextResponse.json({ done: true, reason: "not active" });

  const [{ data: players }, { data: ints }, { data: votes }] = await Promise.all([
    supabase.from("players").select("id, role, is_demo").eq("game_id", gameId),
    supabase.from("interrogations").select("detective_id, suspect_id").eq("game_id", gameId),
    supabase.from("votes").select("voter_id").eq("game_id", gameId),
  ]);
  const suspects = (players ?? []).filter((p) => p.role === "suspect");
  const voted = new Set((votes ?? []).map((v) => v.voter_id));
  const seen = (id: string) => new Set((ints ?? []).filter((i) => i.detective_id === id).map((i) => i.suspect_id));

  // Demo detectives that still have something to do.
  const pending = (players ?? [])
    .filter((p) => p.is_demo && p.role === "detective")
    .filter((p) => seen(p.id).size < suspects.length || !voted.has(p.id));
  if (pending.length === 0 || suspects.length === 0) return NextResponse.json({ done: true });

  const actors = [...pending].sort(() => Math.random() - 0.5).slice(0, ACTORS_PER_TICK);
  const actions: string[] = [];
  for (const d of actors) {
    const met = seen(d.id);
    const fresh = suspects.filter((s) => !met.has(s.id));
    // Interrogate until they've met at least 2 (or everyone), with a 50% chance to keep going after that.
    if (fresh.length > 0 && (met.size < 2 || voted.has(d.id) || Math.random() < 0.5)) {
      const s = pick(fresh);
      const { error } = await supabase
        .from("interrogations")
        .insert({ game_id: gameId, detective_id: d.id, suspect_id: s.id });
      if (!error) actions.push("interrogate");
    } else if (met.size >= 2 && !voted.has(d.id)) {
      const { error } = await supabase
        .from("votes")
        .upsert({ game_id: gameId, voter_id: d.id, suspect_id: pick(suspects).id }, { onConflict: "voter_id" });
      if (!error) actions.push("vote");
    }
  }
  return NextResponse.json({ done: false, actions });
}
