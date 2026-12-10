import { NextResponse } from "next/server";
import { verifyPlayer } from "@/lib/player-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * A detective logs an interrogation by scanning a suspect's QR (suspect_id + code)
 * or typing the suspect's 4-digit code. The code proves they actually met.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/games/[gameId]/interrogate">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();
  const me = await verifyPlayer(supabase, gameId, req);
  if (!me) return NextResponse.json({ error: "Join the game on this phone first." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const suspectId = typeof body.suspect_id === "string" ? body.suspect_id : null;
  if (!/^\d{4}$/.test(code)) return NextResponse.json({ error: "Codes are 4 digits." }, { status: 400 });

  const { data: game } = await supabase.from("games").select("status").eq("id", gameId).maybeSingle();
  if (game?.status !== "active") {
    return NextResponse.json({ error: "Interrogations are closed right now." }, { status: 409 });
  }
  if (me.role !== "detective") {
    return NextResponse.json({ error: "Only detectives can interrogate. You're a suspect!" }, { status: 403 });
  }

  let q = supabase
    .from("players")
    .select("id,name,clue,what_i_do,fun_fact,linkedin_url")
    .eq("game_id", gameId)
    .eq("role", "suspect")
    .eq("code", code);
  if (suspectId) q = q.eq("id", suspectId);
  const { data: suspect } = await q.maybeSingle();
  if (!suspect) {
    return NextResponse.json({ error: "That code doesn't match any suspect. Check it and try again." }, { status: 404 });
  }

  const { error } = await supabase
    .from("interrogations")
    .insert({ game_id: gameId, detective_id: me.id, suspect_id: suspect.id });
  const already = error?.code === "23505"; // unique (detective, suspect)
  if (error && !already) return NextResponse.json({ error: "Couldn't log that. Try again." }, { status: 500 });

  return NextResponse.json({ suspect, already });
}
