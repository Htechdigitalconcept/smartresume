-- SmartResume admin dashboard aggregates: counts only, never document content.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- Who is an admin? A signed-in user whose Auth `app_metadata` contains
-- {"role": "admin"}. Only the project owner can set app_metadata (from the
-- Dashboard's Authentication → Users screen, or with SQL like):
--   update auth.users
--      set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}'::jsonb
--    where email = 'you@example.com';
-- Users cannot grant themselves this claim through the API, so a normal
-- account calling admin_stats() simply gets a permission error.

create or replace function public.is_admin() returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'), false);
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  stats jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'generated_at', now(),
    'accounts', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'new_7d', (select count(*) from auth.users where created_at >= now() - interval '7 days'),
      'new_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days')
    ),
    'installs', jsonb_build_object(
      'total', (select count(*) from public.installs),
      'signed_in', (select count(*) from public.installs where account_id is not null),
      'accounts', (select count(distinct account_id) from public.installs where account_id is not null),
      'new_7d', (select count(*) from public.installs where first_seen >= now() - interval '7 days'),
      'new_30d', (select count(*) from public.installs where first_seen >= now() - interval '30 days'),
      'active_7d', (select count(*) from public.installs where last_seen >= now() - interval '7 days'),
      'active_30d', (select count(*) from public.installs where last_seen >= now() - interval '30 days')
    ),
    'documents', jsonb_build_object(
      'resumes', (select count(*) from public.documents where kind = 'resume' and not deleted),
      'jobs', (select count(*) from public.documents where kind = 'job' and not deleted),
      'letters', (select count(*) from public.documents where kind = 'letter' and not deleted),
      'updated_7d', (select count(*) from public.documents where not deleted and updated_at >= now() - interval '7 days'),
      'updated_30d', (select count(*) from public.documents where not deleted and updated_at >= now() - interval '30 days')
    ),
    'signups_14d', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(u.c, 0)) order by d.day)
      from (select (generate_series(current_date - 13, current_date, interval '1 day'))::date as day) d
      left join (
        select created_at::date as day, count(*)::int as c
        from auth.users
        group by 1
      ) u using (day)
    ), '[]'::jsonb),
    'top_referrers', coalesce((
      select jsonb_agg(jsonb_build_object('referrer_id', referrer_id, 'installs', c) order by c desc)
      from (
        select referrer_id, count(*)::int as c
        from public.installs
        where referrer_id is not null
        group by 1
        order by c desc
        limit 10
      ) r
    ), '[]'::jsonb)
  ) into stats;

  return stats;
end;
$$;

revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- Quick check in the SQL editor after marking yourself as admin and signing in:
--   select public.admin_stats();
