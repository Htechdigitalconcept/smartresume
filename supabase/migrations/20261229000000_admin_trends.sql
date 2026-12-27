-- SmartResume owner console Phase 1: trend series + review-prompt funnel.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- Extends admin_stats() (see 20261226000000_admin_stats.sql) with:
--   installs_14d            installs first seen per day (immutable, so the
--                           history is exact)
--   documents_updated_14d   documents whose latest update falls on each day
--                           (a snapshot view: counts settle as docs age)
--   reviews                 totals + visible average + how many accounts were
--                           shown the post-download review prompt
--                           (review_prompted_at in user metadata) and how many
--                           of those went on to review
-- Everything older keeps its exact previous shape, so the console works the
-- same before this runs — the new charts simply stay hidden until it has.
-- Counts only, never document content.

create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  stats jsonb;
  review_stats jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;

  -- Reviews live in their own migration; if it has not run yet, report zeros
  -- instead of failing the whole dashboard.
  begin
    select jsonb_build_object(
      'total', (select count(*) from public.reviews),
      'visible', (select count(*) from public.reviews where not hidden),
      'average', coalesce((select round(avg(rating)::numeric, 1) from public.reviews where not hidden), 0),
      'prompted', (
        select count(*) from auth.users
        where raw_user_meta_data ->> 'review_prompted_at' is not null
      ),
      'prompted_and_reviewed', (
        select count(*) from auth.users u
        where u.raw_user_meta_data ->> 'review_prompted_at' is not null
          and exists (select 1 from public.reviews r where r.user_id = u.id)
      )
    ) into review_stats;
  exception when undefined_table then
    review_stats := jsonb_build_object(
      'total', 0, 'visible', 0, 'average', 0, 'prompted', 0, 'prompted_and_reviewed', 0
    );
  end;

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
    'reviews', review_stats,
    'signups_14d', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(u.c, 0)) order by d.day)
      from (select (generate_series(current_date - 13, current_date, interval '1 day'))::date as day) d
      left join (
        select created_at::date as day, count(*)::int as c
        from auth.users
        group by 1
      ) u using (day)
    ), '[]'::jsonb),
    'installs_14d', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(i.c, 0)) order by d.day)
      from (select (generate_series(current_date - 13, current_date, interval '1 day'))::date as day) d
      left join (
        select first_seen::date as day, count(*)::int as c
        from public.installs
        group by 1
      ) i using (day)
    ), '[]'::jsonb),
    'documents_updated_14d', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'count', coalesce(u.c, 0)) order by d.day)
      from (select (generate_series(current_date - 13, current_date, interval '1 day'))::date as day) d
      left join (
        select updated_at::date as day, count(*)::int as c
        from public.documents
        where not deleted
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
