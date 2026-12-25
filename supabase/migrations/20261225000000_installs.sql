-- SmartResume install counting: one row per anonymous browser install, linked to an
-- account when the user signs in. Run in the Supabase SQL editor (or `supabase db push`).
-- Safe to run again. Until this table exists, the app's counting requests fail silently
-- and nothing is recorded.
--
-- Counting queries (SQL editor):
--   select count(*) as installs,
--          count(account_id) as installs_signed_in,
--          count(distinct account_id) as accounts
--     from public.installs;
--   select count(*) as active_installs_30d
--     from public.installs where last_seen > now() - interval '30 days';
--   select referrer_id, count(*) as installs_brought_in
--     from public.installs where referrer_id is not null
--     group by referrer_id order by installs_brought_in desc limit 20;

create table if not exists public.installs (
  install_id text primary key check (char_length(install_id) between 1 and 64),
  account_id uuid references auth.users (id) on delete set null,
  referrer_id text check (referrer_id is null or char_length(referrer_id) between 1 and 64),
  first_seen timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);

-- Row Level Security: an install may report (insert/upsert) itself, but nobody can
-- read rows through the API — counts are read by the site owner in the SQL editor.
alter table public.installs enable row level security;

drop policy if exists "report own install" on public.installs;
create policy "report own install" on public.installs
  for insert to anon, authenticated with check (true);

drop policy if exists "refresh own install report" on public.installs;
create policy "refresh own install report" on public.installs
  for update to anon, authenticated using (true) with check (true);

revoke all on table public.installs from public;
grant insert, update on table public.installs to anon, authenticated;
