-- "Connect on LinkedIn" taps: one row per (player -> person) pair. Written only by the server.
create table public.connects (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  target_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (player_id, target_id)
);
create index connects_game_id_idx on public.connects(game_id);
create index connects_target_id_idx on public.connects(target_id);
alter table public.connects enable row level security;
create policy "connects read" on public.connects for select to anon, authenticated using (true);
grant select on public.connects to anon, authenticated;
grant all on public.connects to service_role;
alter publication supabase_realtime add table public.connects;
