import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const clean = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export async function POST(req: Request, ctx: RouteContext<"/api/games/[gameId]/join">) {
  const { gameId } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const name = clean(body.name, 40);
  if (!name) return NextResponse.json({ error: "We need a name for the record." }, { status: 400 });

  let linkedin = clean(body.linkedin_url, 300);
  if (linkedin && !/^https?:\/\//i.test(linkedin)) linkedin = `https://${linkedin}`;

  const supabase = getSupabaseAdmin();
  const { data: game } = await supabase.from("games").select("status").eq("id", gameId).maybeSingle();
  if (!game) return NextResponse.json({ error: "This case file doesn't exist." }, { status: 404 });

  const { data: player, error } = await supabase
    .from("players")
    .insert({
      game_id: gameId,
      name,
      fun_fact: clean(body.fun_fact, 200),
      what_i_do: clean(body.what_i_do, 300),
      linkedin_url: linkedin,
      email: clean(body.email, 200),
      // Late arrivals after the mystery started join as detectives.
      role: game.status === "active" ? "detective" : null,
    })
    .select("id,name")
    .single();
  if (error || !player) return NextResponse.json({ error: "The statement didn't go through." }, { status: 500 });

  const token = crypto.randomUUID();
  const { error: tokenError } = await supabase.from("player_tokens").insert({ player_id: player.id, token });
  if (tokenError) return NextResponse.json({ error: "The statement didn't go through." }, { status: 500 });

  return NextResponse.json({ id: player.id, name: player.name, token });
}
