"use client";

export const playerKey = (gameId: string) => `alibi:player:${gameId}`;
export const tokenKey = (gameId: string) => `alibi:token:${gameId}`;

export function getSession(gameId: string): { playerId: string; token: string | null } | null {
  const playerId = localStorage.getItem(playerKey(gameId));
  return playerId ? { playerId, token: localStorage.getItem(tokenKey(gameId)) } : null;
}

export function authHeaders(playerId: string, token: string | null): HeadersInit {
  return {
    "Content-Type": "application/json",
    "x-player-id": playerId,
    "x-player-token": token ?? "",
  };
}

export type SuspectContact = {
  id: string;
  name: string;
  clue: string | null;
  what_i_do: string | null;
  fun_fact: string | null;
  linkedin_url: string | null;
};

/** Log an interrogation. Returns the suspect's card or an error message. */
export async function interrogate(
  gameId: string,
  playerId: string,
  token: string | null,
  body: { suspect_id?: string; code: string },
): Promise<{ suspect: SuspectContact; already: boolean } | { error: string }> {
  try {
    const res = await fetch(`/api/games/${gameId}/interrogate`, {
      method: "POST",
      headers: authHeaders(playerId, token),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) return { error: data.error ?? "Couldn't log that interrogation." };
    return data;
  } catch {
    return { error: "No connection. Try again." };
  }
}
