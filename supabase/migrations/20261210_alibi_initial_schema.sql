-- Applied to the Supabase project via the Supabase MCP. Kept here for reference.
-- See also 20261210_alibi_table_grants.sql
create table public.games (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Murder on the 8th Floor',
  location text not null default '135 Madison Avenue, 8th Floor, New York',
  status text not null default 'lobby',
  ending text,
  created_at timestamptz not null default now()
);
create table public.players (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  name text not null, fun_fact text, what_i_do text, linkedin_url text, email text,
  role text, character text, alibi text, clue text, trigger_question text, line text, task text, code text,
  created_at timestamptz not null default now()
);
create index players_game_id_idx on public.players(game_id);
create table public.interrogations (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  detective_id uuid not null references public.players(id) on delete cascade,
  suspect_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (detective_id, suspect_id)
);
create index interrogations_game_id_idx on public.interrogations(game_id);
create index interrogations_suspect_id_idx on public.interrogations(suspect_id);
create table public.votes (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  voter_id uuid not null unique references public.players(id) on delete cascade,
  suspect_id uuid not null references public.players(id) on delete cascade
);
create index votes_game_id_idx on public.votes(game_id);
create index votes_suspect_id_idx on public.votes(suspect_id);
create table public.game_secrets (
  game_id uuid primary key references public.games(id) on delete cascade,
  killer_player_id uuid references public.players(id) on delete set null
);
create index game_secrets_killer_idx on public.game_secrets(killer_player_id);

alter table public.games enable row level security;
alter table public.players enable row level security;
alter table public.interrogations enable row level security;
alter table public.votes enable row level security;
alter table public.game_secrets enable row level security; -- no policies: server (secret key) only

create policy "games read"   on public.games for select to anon, authenticated using (true);
create policy "games insert" on public.games for insert to anon, authenticated with check (true);
create policy "games update" on public.games for update to anon, authenticated using (true) with check (true);
create policy "players read"   on public.players for select to anon, authenticated using (true);
create policy "players insert" on public.players for insert to anon, authenticated with check (true);
create policy "players update" on public.players for update to anon, authenticated using (true) with check (true);
create policy "interrogations read"   on public.interrogations for select to anon, authenticated using (true);
create policy "interrogations insert" on public.interrogations for insert to anon, authenticated with check (true);
create policy "votes read"   on public.votes for select to anon, authenticated using (true);
create policy "votes insert" on public.votes for insert to anon, authenticated with check (true);
create policy "votes update" on public.votes for update to anon, authenticated using (true) with check (true);
revoke all on public.game_secrets from anon, authenticated;

alter publication supabase_realtime add table public.games, public.players, public.interrogations, public.votes;
