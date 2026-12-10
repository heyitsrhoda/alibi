"use client";

import { use, useEffect, useState } from "react";
import { IncidentBadge } from "@/components/IncidentBadge";
import { Wordmark } from "@/components/Wordmark";
import { getSupabase, type Game } from "@/lib/supabase";

const storageKey = (gameId: string) => `alibi:player:${gameId}`;

type Form = { name: string; fun_fact: string; what_i_do: string; linkedin_url: string; email: string };
const empty: Form = { name: "", fun_fact: "", what_i_do: "", linkedin_url: "", email: "" };

function normalizeLinkedIn(v: string) {
  const s = v.trim();
  if (!s) return null;
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

export function JoinClient({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = use(params);
  const [game, setGame] = useState<Game | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "form" | "joined">("loading");
  const [joinedName, setJoinedName] = useState("");
  const [form, setForm] = useState<Form>(empty);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    let cancelled = false;
    (async () => {
      const { data: g } = await supabase.from("games").select("*").eq("id", gameId).maybeSingle();
      if (cancelled) return;
      if (!g) return setState("missing");
      setGame(g as Game);

      const savedId = localStorage.getItem(storageKey(gameId));
      if (savedId) {
        const { data: p } = await supabase.from("players").select("id,name").eq("id", savedId).maybeSingle();
        if (cancelled) return;
        if (p) {
          setJoinedName(p.name);
          return setState("joined");
        }
        localStorage.removeItem(storageKey(gameId));
      }
      setState("form");
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError("We need a name for the record.");
    setSubmitting(true);
    setError(null);
    const { data, error: err } = await getSupabase()
      .from("players")
      .insert({
        game_id: gameId,
        name: form.name.trim().slice(0, 40),
        fun_fact: form.fun_fact.trim() || null,
        what_i_do: form.what_i_do.trim() || null,
        linkedin_url: normalizeLinkedIn(form.linkedin_url),
        email: form.email.trim() || null,
      })
      .select("id,name")
      .single();
    setSubmitting(false);
    if (err || !data) return setError("The statement didn't go through. Try again.");
    localStorage.setItem(storageKey(gameId), data.id);
    setJoinedName(data.name);
    setState("joined");
  }

  const field =
    "mt-1.5 w-full rounded-md border border-paper/15 bg-black/40 px-4 py-3 text-base text-paper placeholder:text-muted/70 outline-none transition focus:border-blood focus:ring-1 focus:ring-blood";
  const label = "block font-type text-sm uppercase tracking-[0.15em] text-paper/90";

  return (
    <main className="noir-bg flex flex-1 flex-col items-center px-5 pb-12 pt-8">
      <div className="w-full max-w-md">
        <div className="flex items-center justify-between">
          <Wordmark className="text-2xl" />
          <IncidentBadge />
        </div>

        {state === "loading" && <p className="mt-16 text-center font-type text-muted">Pulling the case file…</p>}

        {state === "missing" && (
          <p className="mt-16 text-center font-type text-xl text-muted">
            This case file doesn&apos;t exist. Check the QR code and try again.
          </p>
        )}

        {state === "joined" && (
          <div className="pop-in mt-16 rounded-lg border border-blood/50 bg-blood-dark/20 p-8 text-center">
            <p className="font-type text-sm uppercase tracking-[0.2em] text-blood">Statement on file</p>
            <h1 className="mt-4 font-type text-3xl text-paper">You&apos;re in the building, {joinedName}.</h1>
            <p className="mt-4 text-muted">
              Look up at the screen. Your role is coming. Keep this page open, and trust no one.
            </p>
          </div>
        )}

        {state === "form" && (
          <form onSubmit={submit} className="mt-8 space-y-5">
            <div>
              <p className="text-sm text-muted">{game?.title}</p>
              <h1 className="mt-1 font-type text-4xl text-paper">Give your statement</h1>
              <p className="mt-2 text-sm text-muted">
                Everyone here is a suspect. Tell the detectives who you are.
              </p>
            </div>

            <label className="block">
              <span className={label}>Name *</span>
              <input className={field} value={form.name} onChange={set("name")} autoComplete="given-name" placeholder="What should people call you?" required maxLength={40} />
            </label>

            <label className="block">
              <span className={label}>One fun fact</span>
              <input className={field} value={form.fun_fact} onChange={set("fun_fact")} placeholder="I once got lost in IKEA for 3 hours" maxLength={200} />
            </label>

            <label className="block">
              <span className={label}>What I do / what I&apos;m building</span>
              <textarea className={`${field} min-h-24 resize-y`} value={form.what_i_do} onChange={set("what_i_do")} placeholder="Product designer at a climate startup" maxLength={300} />
            </label>

            <label className="block">
              <span className={label}>
                LinkedIn URL <span className="normal-case tracking-normal text-muted">(optional)</span>
              </span>
              <input className={field} value={form.linkedin_url} onChange={set("linkedin_url")} inputMode="url" autoComplete="url" placeholder="linkedin.com/in/you" />
            </label>

            <label className="block">
              <span className={label}>
                Email <span className="normal-case tracking-normal text-muted">(optional)</span>
              </span>
              <input className={field} type="email" value={form.email} onChange={set("email")} autoComplete="email" placeholder="you@example.com" />
            </label>

            {error && <p className="text-sm text-blood">{error}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-md bg-blood py-4 font-type text-xl uppercase tracking-[0.2em] text-paper transition hover:bg-[#ef5b5a] active:scale-[0.98] disabled:opacity-60"
            >
              {submitting ? "Filing…" : "Enter the building"}
            </button>
            <p className="text-center text-xs text-muted">No login. Your details are only shared with this game.</p>
          </form>
        )}
      </div>
    </main>
  );
}
