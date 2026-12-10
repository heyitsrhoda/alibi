import { NextResponse } from "next/server";
import { DEMO_PLAYERS } from "@/lib/demo";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Host tool: add 8 demo players to a game that hasn't started. Once per game. */
export async function POST(_req: Request, ctx: RouteContext<"/api/games/[gameId]/demo">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();

  const { data: game } = await supabase.from("games").select("status").eq("id", gameId).maybeSingle();
  if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });
  if (game.status !== "lobby") {
    return NextResponse.json({ error: "Add demo players before the mystery starts." }, { status: 409 });
  }

  const { count } = await supabase
    .from("players")
    .select("id", { count: "exact", head: true })
    .eq("game_id", gameId)
    .eq("is_demo", true);
  if ((count ?? 0) > 0) return NextResponse.json({ error: "Demo players are already here." }, { status: 409 });

  const { error } = await supabase
    .from("players")
    .insert(DEMO_PLAYERS.map((p) => ({ ...p, game_id: gameId, is_demo: true })));
  if (error) return NextResponse.json({ error: "Couldn't add demo players." }, { status: 500 });

  return NextResponse.json({ ok: true, added: DEMO_PLAYERS.length });
}
