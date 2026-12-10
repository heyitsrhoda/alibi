import { NextResponse } from "next/server";
import { verifyPlayer } from "@/lib/player-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/** Record a "Connect on LinkedIn" tap (once per person pair). Fire-and-forget from the button. */
export async function POST(req: Request, ctx: RouteContext<"/api/games/[gameId]/connect">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();
  const me = await verifyPlayer(supabase, gameId, req);
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const targetId = typeof body.target_id === "string" ? body.target_id : "";
  if (!targetId || targetId === me.id) return NextResponse.json({ error: "Bad target" }, { status: 400 });

  const { data: target } = await supabase
    .from("players")
    .select("id")
    .eq("id", targetId)
    .eq("game_id", gameId)
    .maybeSingle();
  if (!target) return NextResponse.json({ error: "Bad target" }, { status: 400 });

  const { error } = await supabase
    .from("connects")
    .upsert(
      { game_id: gameId, player_id: me.id, target_id: targetId },
      { onConflict: "player_id,target_id", ignoreDuplicates: true },
    );
  if (error) return NextResponse.json({ error: "Couldn't record that." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
