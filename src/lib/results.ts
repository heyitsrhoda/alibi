/** Shape of GET /api/games/[gameId]/results (available once the killer is revealed). */
export type Results = {
  killer: { id: string; name: string };
  ending: string;
  solved: boolean; // the killer got the most detective votes outright
  correct: number; // detectives who voted for the killer
  detectives: number;
  voters: number;
  interrogations: number;
  connects: number;
  players: number;
};

export async function fetchResults(gameId: string): Promise<Results | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`/api/games/${gameId}/results`, { cache: "no-store" });
      if (res.ok) return (await res.json()) as Results;
    } catch {}
    await new Promise((r) => setTimeout(r, 800));
  }
  return null;
}
