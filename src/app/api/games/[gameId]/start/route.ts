import { NextResponse } from "next/server";
import { makeCodes, shuffle, suspectCount, writeMystery, type SuspectInput } from "@/lib/mystery";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

// AI generation can take a while (2 attempts × 45s max).
export const maxDuration = 120;

export async function POST(_req: Request, ctx: RouteContext<"/api/games/[gameId]/start">) {
  const { gameId } = await ctx.params;
  const supabase = getSupabaseAdmin();

  // Atomically claim the game so two clicks can't start it twice.
  const { data: claimed, error: claimError } = await supabase
    .from("games")
    .update({ status: "starting" })
    .eq("id", gameId)
    .eq("status", "lobby")
    .select("id,title,location")
    .maybeSingle();
  if (claimError) return NextResponse.json({ error: claimError.message }, { status: 500 });
  if (!claimed) return NextResponse.json({ error: "This mystery has already started." }, { status: 409 });

  const revert = () => supabase.from("games").update({ status: "lobby" }).eq("id", gameId);

  try {
    const { data: players, error } = await supabase
      .from("players")
      .select("id,name,fun_fact,what_i_do")
      .eq("game_id", gameId);
    if (error) throw error;
    if (!players || players.length === 0) {
      await revert();
      return NextResponse.json({ error: "Nobody is in the building yet." }, { status: 400 });
    }

    const suspects: SuspectInput[] = shuffle(players).slice(0, suspectCount(players.length));
    const killer = suspects[Math.floor(Math.random() * suspects.length)];
    const mystery = await writeMystery(claimed, suspects, killer.id);
    const codes = makeCodes(suspects.length);

    // Suspects get their scripts + a 4-digit code.
    const results = await Promise.all(
      suspects.map((s, i) =>
        supabase
          .from("players")
          .update({ role: "suspect", ...mystery.suspects[s.id], code: codes[i] })
          .eq("id", s.id),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) throw failed.error;

    // Everyone else (including anyone who joined mid-generation) is a detective.
    const { error: detError } = await supabase
      .from("players")
      .update({ role: "detective" })
      .eq("game_id", gameId)
      .not("id", "in", `(${suspects.map((s) => s.id).join(",")})`);
    if (detError) throw detError;

    // The killer lives only in game_secrets.
    const { error: secretError } = await supabase.from("game_secrets").upsert({
      game_id: gameId,
      killer_player_id: mystery.killer_player_id,
      killer_instruction: mystery.killer_instruction,
      ending: mystery.ending,
    });
    if (secretError) throw secretError;

    const { error: statusError } = await supabase.from("games").update({ status: "active" }).eq("id", gameId);
    if (statusError) throw statusError;

    return NextResponse.json({ ok: true, suspects: suspects.length, source: mystery.source });
  } catch (e) {
    console.error("[alibi] start failed", e);
    await revert();
    return NextResponse.json({ error: "Couldn't start the mystery. Try again." }, { status: 500 });
  }
}
