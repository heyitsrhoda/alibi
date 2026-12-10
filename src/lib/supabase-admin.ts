import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Server-only client using the secret key. Bypasses RLS (needed for game_secrets). */
export function getSupabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
