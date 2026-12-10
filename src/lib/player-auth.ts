import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type AuthedPlayer = { id: string; game_id: string; name: string; role: string | null };

/** Verify the device token issued at join. Returns the player, or null if it doesn't match. */
export async function verifyPlayer(
  supabase: SupabaseClient,
  gameId: string,
  req: Request,
): Promise<AuthedPlayer | null> {
  const playerId = req.headers.get("x-player-id");
  const token = req.headers.get("x-player-token");
  if (!playerId || !token) return null;

  const { data } = await supabase
    .from("player_tokens")
    .select("token, players!inner(id, game_id, name, role)")
    .eq("player_id", playerId)
    .eq("players.game_id", gameId)
    .maybeSingle();
  if (!data || data.token !== token) return null;
  return data.players as unknown as AuthedPlayer;
}
