/** Interrogations a detective needs before they can vote. */
export const MIN_INTERROGATIONS_TO_VOTE = 2;

/** Only allow http(s) LinkedIn links (players can write their own URL). */
export function safeLinkedIn(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Pull suspect id + code out of a scanned QR (a /scan/{game}/{suspect}?code= URL) or a bare code. */
export function parseScan(text: string, gameId: string): { suspect_id?: string; code: string } | { error: string } {
  const t = text.trim();
  if (/^\d{4}$/.test(t)) return { code: t };
  try {
    const u = new URL(t);
    const m = u.pathname.match(/^\/scan\/([^/]+)\/([^/]+)\/?$/);
    const code = u.searchParams.get("code") ?? "";
    if (!m || !/^\d{4}$/.test(code)) return { error: "That QR code isn't an Alibi suspect." };
    if (m[1] !== gameId) return { error: "That suspect is from a different game." };
    return { suspect_id: m[2], code };
  } catch {
    return { error: "That QR code isn't an Alibi suspect." };
  }
}
