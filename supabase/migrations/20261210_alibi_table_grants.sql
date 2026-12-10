-- This project does not auto-grant table privileges to API roles; RLS policies need these grants.
grant usage on schema public to anon, authenticated, service_role;
grant all on public.games, public.players, public.interrogations, public.votes, public.game_secrets to service_role;
grant select, insert, update on public.games   to anon, authenticated;
grant select, insert, update on public.players to anon, authenticated;
grant select, insert         on public.interrogations to anon, authenticated;
grant select, insert, update on public.votes   to anon, authenticated;
-- game_secrets: intentionally no grants to anon/authenticated
