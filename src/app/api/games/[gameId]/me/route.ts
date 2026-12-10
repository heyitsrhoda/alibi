import { NextResponse } from "next/server";
import { verifyPlayer } from "@/lib/player-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Private info for one player's phone. Requires the device token issued at join. */
export async function GET(req: Request, ctx: RouteContext<"/api/games/[gameId]/me">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();
  const me = await verifyPlayer(supabase, gameId, req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: secret } = await supabase
    .from("game_secrets")
    .select("killer_player_id, killer_instruction")
    .eq("game_id", gameId)
    .maybeSingle();

  const isKiller = !!secret && secret.killer_player_id === me.id;
  return NextResponse.json(
    { is_killer: isKiller, killer_instruction: isKiller ? secret!.killer_instruction : null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
