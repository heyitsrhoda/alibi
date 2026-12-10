import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const insert: Record<string, string> = {};
  if (typeof body.title === "string" && body.title.trim()) insert.title = body.title.trim().slice(0, 120);
  if (typeof body.location === "string" && body.location.trim())
    insert.location = body.location.trim().slice(0, 200);

  const supabase = getSupabaseAdmin();
  const { data: game, error } = await supabase.from("games").insert(insert).select("id").single();
  if (error || !game) {
    return NextResponse.json({ error: error?.message ?? "Could not create game" }, { status: 500 });
  }

  // Private row for the killer; filled in when the game starts.
  const { error: secretError } = await supabase.from("game_secrets").insert({ game_id: game.id });
  if (secretError) {
    return NextResponse.json({ error: secretError.message }, { status: 500 });
  }

  return NextResponse.json({ id: game.id });
}
