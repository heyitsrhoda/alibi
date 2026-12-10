import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Private info for one player's phone. Requires the device token issued at join. */
export async function GET(req: Request, ctx: RouteContext<"/api/games/[gameId]/me">) {
  const { gameId } = await ctx.params;
  const playerId = req.headers.get("x-player-id");
  const token = req.headers.get("x-player-token");
  if (!playerId || !token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = getSupabaseAdmin();
  const { data: tok } = await supabase
    .from("player_tokens")
    .select("token, players!inner(game_id)")
    .eq("player_id", playerId)
    .eq("players.game_id", gameId)
    .maybeSingle();
  if (!tok || tok.token !== token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: secret } = await supabase
    .from("game_secrets")
    .select("killer_player_id, killer_instruction")
    .eq("game_id", gameId)
    .maybeSingle();

  const isKiller = !!secret && secret.killer_player_id === playerId;
  return NextResponse.json(
    { is_killer: isKiller, killer_instruction: isKiller ? secret!.killer_instruction : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
