"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function StartGameButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/games", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data.id) throw new Error(data.error ?? "Could not open the case file");
      router.push(`/stage/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={start}
        disabled={loading}
        className="w-full max-w-sm rounded-md bg-blood px-10 py-5 font-type text-2xl uppercase tracking-[0.2em] text-paper shadow-[0_0_40px_rgba(226,75,74,0.35)] transition hover:bg-[#ef5b5a] active:scale-[0.98] disabled:opacity-60"
      >
        {loading ? "Opening case…" : "Start a Game"}
      </button>
      {error && <p className="text-sm text-blood">{error}</p>}
    </div>
  );
}
