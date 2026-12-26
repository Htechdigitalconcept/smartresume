-- SmartResume owner extras: the users list and time-windowed app notices.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
-- Requires 20261226000000_admin_stats.sql (defines is_admin()).

-- is_admin() must be callable by signed-out visitors too, because the notices
-- read policy below evaluates it for them (it safely returns false then).
grant execute on function public.is_admin() to anon;

-- ---------------------------------------------------------------- users list
-- Counts-only grew up: the owner can also see who has accounts (newest 500).
create or replace function public.admin_users() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  users jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'email', email,
      'created_at', created_at,
      'last_sign_in_at', last_sign_in_at,
      'provider', raw_app_meta_data ->> 'provider'
    ) order by created_at desc
  ), '[]'::jsonb)
  into users
  from (
    select email, created_at, last_sign_in_at, raw_app_meta_data
    from auth.users
    order by created_at desc
    limit 500
  ) u;

  return users;
end;
$$;

revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;

-- ------------------------------------------------------------------- notices
-- A notice is a short message shown as a banner inside the app, but only
-- between starts_at and ends_at (and only while active). Anyone may read the
-- currently-running notice; only the admin can create, edit or remove them.
create table if not exists public.notices (
  id         uuid        primary key default gen_random_uuid(),
  message    text        not null check (char_length(message) between 1 and 500),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  active     boolean     not null default true,
  created_at timestamptz not null default now(),
  constraint notices_window check (ends_at > starts_at)
);

alter table public.notices enable row level security;

drop policy if exists "read running notices" on public.notices;
create policy "read running notices" on public.notices
  for select to anon, authenticated
  using (public.is_admin() or (active and starts_at <= now() and ends_at > now()));

drop policy if exists "admin writes notices" on public.notices;
create policy "admin writes notices" on public.notices
  for insert to authenticated with check (public.is_admin());

drop policy if exists "admin changes notices" on public.notices;
create policy "admin changes notices" on public.notices
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admin removes notices" on public.notices;
create policy "admin removes notices" on public.notices
  for delete to authenticated using (public.is_admin());

revoke all on table public.notices from public;
grant select on table public.notices to anon, authenticated;
grant insert, update, delete on table public.notices to authenticated;
