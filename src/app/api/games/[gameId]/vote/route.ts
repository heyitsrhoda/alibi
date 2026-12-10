import { NextResponse } from "next/server";
import { verifyPlayer } from "@/lib/player-auth";
import { MIN_INTERROGATIONS_TO_VOTE } from "@/lib/rules";
import { getSupabaseAdmin } from "@/lib/supabase-admin";



/** Cast or change your vote for the killer. One per player; changeable while the game is active. */
export async function POST(req: Request, ctx: RouteContext<"/api/games/[gameId]/vote">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();
  const me = await verifyPlayer(supabase, gameId, req);
  if (!me) return NextResponse.json({ error: "Join the game on this phone first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const suspectId = typeof body.suspect_id === "string" ? body.suspect_id : "";

  const { data: game } = await supabase.from("games").select("status").eq("id", gameId).maybeSingle();
  if (game?.status !== "active") return NextResponse.json({ error: "Voting is closed." }, { status: 409 });

  const { count } = await supabase
    .from("interrogations")
    .select("id", { count: "exact", head: true })
    .eq("detective_id", me.id);
  if ((count ?? 0) < MIN_INTERROGATIONS_TO_VOTE) {
    return NextResponse.json(
      { error: `Interrogate at least ${MIN_INTERROGATIONS_TO_VOTE} suspects before you vote.` },
      { status: 403 },
    );
  }

  const { data: suspect } = await supabase
    .from("players")
    .select("id")
    .eq("id", suspectId)
    .eq("game_id", gameId)
    .eq("role", "suspect")
    .maybeSingle();
  if (!suspect) return NextResponse.json({ error: "That's not one of the suspects." }, { status: 400 });

  const { error } = await supabase
    .from("votes")
    .upsert({ game_id: gameId, voter_id: me.id, suspect_id: suspect.id }, { onConflict: "voter_id" });
  if (error) return NextResponse.json({ error: "Couldn't save your vote. Try again." }, { status: 500 });

  return NextResponse.json({ ok: true, suspect_id: suspect.id });
}
