-- SmartResume owner audit log: who did what in the owner console, and when.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
-- Requires 20261226000000_admin_stats.sql (defines is_admin()).
--
-- Append-only from the app's point of view: the owner can insert and read,
-- but there are no update/delete grants. Rows are best-effort — the console
-- writes them after successful actions and never blocks on failure (e.g.
-- before this migration has run, logging simply no-ops).

create table if not exists public.admin_audit (
  id          uuid        primary key default gen_random_uuid(),
  actor_email text        not null check (char_length(actor_email) between 1 and 254),
  action      text        not null check (char_length(action) between 1 and 80),
  target      text        not null default '' check (char_length(target) <= 200),
  created_at  timestamptz not null default now()
);

alter table public.admin_audit enable row level security;

drop policy if exists "owner writes audit entries" on public.admin_audit;
create policy "owner writes audit entries" on public.admin_audit
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "owner reads audit entries" on public.admin_audit;
create policy "owner reads audit entries" on public.admin_audit
  for select to authenticated
  using (public.is_admin());

revoke all on table public.admin_audit from public;
grant insert, select on table public.admin_audit to authenticated;
