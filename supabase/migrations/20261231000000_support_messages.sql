-- SmartResume support inbox: messages from the in-app contact form.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
-- Requires 20261226000000_admin_stats.sql (defines is_admin()).
--
-- Anyone (signed in or not) may SEND a message; only the owner can read,
-- update or delete them. Shape limits live in CHECK constraints, so a raw
-- API caller cannot store oversized rows. Messages start open (done=false);
-- the insert policy refuses rows that arrive pre-marked done.

create table if not exists public.support_messages (
  id         uuid        primary key default gen_random_uuid(),
  name       text        not null check (char_length(btrim(name)) between 1 and 80),
  email      text        not null check (char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  message    text        not null check (char_length(btrim(message)) between 1 and 2000),
  done       boolean     not null default false,
  created_at timestamptz not null default now()
);

alter table public.support_messages enable row level security;

drop policy if exists "anyone can send support messages" on public.support_messages;
create policy "anyone can send support messages" on public.support_messages
  for insert to anon, authenticated
  with check (not done);

drop policy if exists "owner reads support messages" on public.support_messages;
create policy "owner reads support messages" on public.support_messages
  for select to authenticated
  using (public.is_admin());

drop policy if exists "owner updates support messages" on public.support_messages;
create policy "owner updates support messages" on public.support_messages
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "owner deletes support messages" on public.support_messages;
create policy "owner deletes support messages" on public.support_messages
  for delete to authenticated
  using (public.is_admin());

revoke all on table public.support_messages from public;
grant insert on table public.support_messages to anon, authenticated;
grant select, update, delete on table public.support_messages to authenticated;
