import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Close voting and reveal the killer. Publishes the ending on the game row (Realtime tells every screen). */
export async function POST(_req: Request, ctx: RouteContext<"/api/games/[gameId]/reveal">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();

  const { data: secret } = await supabase
    .from("game_secrets")
    .select("killer_player_id, ending")
    .eq("game_id", gameId)
    .maybeSingle();
  if (!secret?.killer_player_id) {
    return NextResponse.json({ error: "There's no mystery to reveal yet." }, { status: 409 });
  }

  // Atomic: only an active game can be revealed, and only once.
  const { data: game, error } = await supabase
    .from("games")
    .update({ status: "revealed", ending: secret.ending })
    .eq("id", gameId)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!game) return NextResponse.json({ error: "Already revealed, or the mystery hasn't started." }, { status: 409 });

  return NextResponse.json({ ok: true });
}
