-- Server-only secrets for the killer and the ending (kept out of the public games/players tables)
alter table public.game_secrets
  add column killer_instruction text,
  add column ending text;

-- Per-player device token so only the real player can ask "am I the killer?"
create table public.player_tokens (
  player_id uuid primary key references public.players(id) on delete cascade,
  token text not null
);
alter table public.player_tokens enable row level security; -- no policies: server only
revoke all on public.player_tokens from anon, authenticated;
grant all on public.player_tokens to service_role;
