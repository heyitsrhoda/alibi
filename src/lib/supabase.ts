import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

/** Browser-safe client (publishable key, governed by RLS). */
export function getSupabase(): SupabaseClient {
  if (!client) {
    client = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    );
  }
  return client;
}

export type Game = {
  id: string;
  title: string;
  location: string;
  status: string;
  ending: string | null;
  created_at: string;
};

export type Player = {
  id: string;
  game_id: string;
  name: string;
  fun_fact: string | null;
  what_i_do: string | null;
  linkedin_url: string | null;
  email: string | null;
  role: string | null;
  character: string | null;
  alibi: string | null;
  clue: string | null;
  trigger_question: string | null;
  line: string | null;
  task: string | null;
  code: string | null;
  is_demo: boolean;
  created_at: string;
};
