-- SmartResume server hardening: premium entitlements + rate-limited writes.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- IMPORTANT ORDER: set SUPABASE_SERVICE_ROLE_KEY in the server environment
-- (Vercel project settings / wrangler vars) BEFORE running this file. After
-- it runs, browsers can no longer write `installs` or `support_messages`
-- directly — those writes go through the rate-limited /api/install and
-- /api/support functions, which use the service key. Until the env var is
-- set, those functions fall back to the anon key and will fail after this
-- migration, silently (install counting) or visibly (support form).
--
--   public.entitlements    one row per user: plan + status. Read by the user
--                          themselves (RLS own-row) and by the AI endpoint's
--                          entitlement check. Written only by billing/admin
--                          tooling with the service key — no client writes.
--   public.api_rate_limits hourly buckets counted by the `rate_hit` RPC,
--                          called only by the server functions.
--   installs / support_messages: direct anon writes revoked.

create table if not exists public.entitlements (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  plan               text not null default 'free' check (plan in ('free', 'premium', 'pro')),
  status             text not null default 'none' check (status in ('none', 'trialing', 'active', 'past_due', 'canceled')),
  current_period_end timestamptz,
  updated_at         timestamptz not null default now()
);

alter table public.entitlements enable row level security;

drop policy if exists "users read own entitlement" on public.entitlements;
create policy "users read own entitlement" on public.entitlements
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.entitlements from public;
grant select on table public.entitlements to authenticated;

create table if not exists public.api_rate_limits (
  bucket       text not null check (char_length(bucket) between 1 and 128),
  window_start timestamptz not null,
  hits         int not null default 0 check (hits >= 0),
  primary key (bucket, window_start)
);

alter table public.api_rate_limits enable row level security;

revoke all on table public.api_rate_limits from public, anon, authenticated;

-- Atomically counts one hit and returns the running total for the bucket.
-- Called by the server functions with the service key only.
create or replace function public.rate_hit(p_bucket text, p_window_start timestamptz) returns int
language plpgsql security definer
set search_path = ''
as $$
declare
  v_hits int;
begin
  if p_bucket is null or char_length(p_bucket) not between 1 and 128 or p_window_start is null then
    return 0;
  end if;
  insert into public.api_rate_limits (bucket, window_start, hits)
  values (p_bucket, p_window_start, 1)
  on conflict (bucket, window_start) do update
    set hits = public.api_rate_limits.hits + 1
    returning hits into v_hits;
  return v_hits;
end;
$$;

revoke all on function public.rate_hit(text, timestamptz) from public, anon, authenticated;
grant execute on function public.rate_hit(text, timestamptz) to service_role;

-- Installs: writes now go through /api/install (service key).
drop policy if exists "report own install" on public.installs;
drop policy if exists "refresh own install report" on public.installs;
revoke insert, update on table public.installs from anon, authenticated;

-- Support messages: writes now go through /api/support (service key).
-- The owner read/update/delete policies are untouched.
drop policy if exists "anyone can send support messages" on public.support_messages;
revoke insert on table public.support_messages from anon, authenticated;
