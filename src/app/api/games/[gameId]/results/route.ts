import { NextResponse } from "next/server";
import type { Results } from "@/lib/results";
import { getSupabaseAdmin } from "@/lib/supabase-admin";


/** Public once the killer is revealed (never before). */
export async function GET(_req: Request, ctx: RouteContext<"/api/games/[gameId]/results">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();

  const { data: game } = await supabase.from("games").select("status, ending").eq("id", gameId).maybeSingle();
  if (game?.status !== "revealed") return NextResponse.json({ error: "Not revealed yet." }, { status: 409 });

  const [{ data: secret }, { data: players }, { data: votes }, ints, connects] = await Promise.all([
    supabase.from("game_secrets").select("killer_player_id").eq("game_id", gameId).maybeSingle(),
    supabase.from("players").select("id, name, role").eq("game_id", gameId),
    supabase.from("votes").select("voter_id, suspect_id").eq("game_id", gameId),
    supabase.from("interrogations").select("id", { count: "exact", head: true }).eq("game_id", gameId),
    supabase.from("connects").select("id", { count: "exact", head: true }).eq("game_id", gameId),
  ]);

  const killerId = secret?.killer_player_id;
  const killer = (players ?? []).find((p) => p.id === killerId);
  if (!killer) return NextResponse.json({ error: "Killer not found." }, { status: 500 });

  const detectiveIds = new Set((players ?? []).filter((p) => p.role === "detective").map((p) => p.id));
  const detectiveVotes = (votes ?? []).filter((v) => detectiveIds.has(v.voter_id));

  const tally: Record<string, number> = {};
  for (const v of detectiveVotes) tally[v.suspect_id] = (tally[v.suspect_id] ?? 0) + 1;
  const killerVotes = tally[killer.id] ?? 0;
  const topOther = Math.max(0, ...Object.entries(tally).filter(([id]) => id !== killer.id).map(([, n]) => n));

  const results: Results = {
    killer: { id: killer.id, name: killer.name },
    ending: game.ending ?? "",
    solved: killerVotes > 0 && killerVotes > topOther, // the killer got the most votes outright
    correct: killerVotes,
    detectives: detectiveIds.size,
    voters: detectiveVotes.length,
    interrogations: ints.count ?? 0,
    connects: connects.count ?? 0,
    players: (players ?? []).length,
  };
  return NextResponse.json(results, { headers: { "Cache-Control": "no-store" } });
}
