-- SmartResume app traffic recording for the owner console.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- The app reports one anonymous page view per route change (bucketed by app
-- area, never the raw URL) against the same random install ID used for
-- install counting. Until this migration runs, those reports fail silently
-- and nothing is recorded; the console simply hides the traffic section.
--
--   public.visits         one row per install per day: unique daily visitors
--                         and a per-install view count (capped in the RPC).
--   public.traffic_daily  anonymous per-area page-view totals per day.
--   public.record_visit() the only writer; validates its inputs and caps
--                         each install at 500 views/day.
--   public.admin_stats()  gains `traffic` totals, a 30-day `traffic_30d`
--                         series (visitors + views per day) and the
--                         `top_areas_30d` page-view ranking. Everything else
--                         keeps its exact previous shape.
-- Counts only — no document content, no URLs, no personal details. The
-- owner console route is never recorded by the app.

create table if not exists public.visits (
  install_id text not null check (char_length(install_id) between 1 and 64),
  day        date not null default current_date,
  views      int  not null default 0 check (views >= 0),
  primary key (install_id, day)
);

create table if not exists public.traffic_daily (
  day   date not null,
  area  text not null check (area in (
    'home', 'dashboard', 'templates', 'examples', 'bullet-bank', 'import',
    'job-match', 'tracker', 'test-sprint', 'paye-checker', 'interview-prep',
    'cover-letters', 'resume-check', 'editor', 'shared-resume', 'settings',
    'privacy', 'terms', 'guide', 'other'
  )),
  views int  not null default 0 check (views >= 0),
  primary key (day, area)
);

-- Nobody reads or writes these tables through the API: the writer RPC is
-- security-definer, and the reader is admin_stats() (owner role only).
alter table public.visits enable row level security;
alter table public.traffic_daily enable row level security;

revoke all on table public.visits from public, anon, authenticated;
revoke all on table public.traffic_daily from public, anon, authenticated;

create or replace function public.record_visit(p_install_id text, p_area text) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_day date := current_date;
  v_views int;
begin
  -- Anything malformed is silently ignored: the app treats reporting as
  -- best-effort, and junk input should never become errors worth logging.
  if p_install_id is null or p_install_id !~ '^[A-Za-z0-9-]{1,64}$' then
    return;
  end if;
  if p_area is null or p_area not in (
    'home', 'dashboard', 'templates', 'examples', 'bullet-bank', 'import',
    'job-match', 'tracker', 'test-sprint', 'paye-checker', 'interview-prep',
    'cover-letters', 'resume-check', 'editor', 'shared-resume', 'settings',
    'privacy', 'terms', 'guide', 'other'
  ) then
    return;
  end if;

  select views into v_views
    from public.visits
   where install_id = p_install_id and day = v_day;
  if found and v_views >= 500 then
    return; -- runaway client: stop counting this install for today
  end if;

  insert into public.visits (install_id, day, views)
  values (p_install_id, v_day, 1)
  on conflict (install_id, day) do update
    set views = public.visits.views + 1;

  insert into public.traffic_daily (day, area, views)
  values (v_day, p_area, 1)
  on conflict (day, area) do update
    set views = public.traffic_daily.views + 1;
end;
$$;

revoke all on function public.record_visit(text, text) from public;
grant execute on function public.record_visit(text, text) to anon, authenticated;

-- admin_stats(): previous shape (20261229000000_admin_trends.sql) plus the
-- traffic fields. If the traffic tables are somehow missing, the traffic
-- fields come back null and the console hides the section instead of failing.
create or replace function public.admin_stats() returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  stats jsonb;
  review_stats jsonb;
  traffic_stats jsonb;
  traffic_series jsonb;
  top_areas jsonb;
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

  -- Traffic tables come from this migration; report nulls if they are missing.
  begin
    select jsonb_build_object(
      'visitors_today', (select count(distinct install_id) from public.visits where day = current_date),
      'views_today', coalesce((select sum(views) from public.traffic_daily where day = current_date), 0),
      'visitors_7d', (select count(distinct install_id) from public.visits where day >= current_date - 6),
      'views_7d', coalesce((select sum(views) from public.traffic_daily where day >= current_date - 6), 0),
      'visitors_30d', (select count(distinct install_id) from public.visits where day >= current_date - 29),
      'views_30d', coalesce((select sum(views) from public.traffic_daily where day >= current_date - 29), 0)
    ) into traffic_stats;

    select coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'visitors', coalesce(v.c, 0), 'views', coalesce(t.c, 0)) order by d.day)
      from (select (generate_series(current_date - 29, current_date, interval '1 day'))::date as day) d
      left join (
        select day, count(distinct install_id)::int as c
        from public.visits
        group by 1
      ) v using (day)
      left join (
        select day, sum(views)::int as c
        from public.traffic_daily
        group by 1
      ) t using (day)
    ), '[]'::jsonb) into traffic_series;

    select coalesce((
      select jsonb_agg(jsonb_build_object('area', area, 'views', c) order by c desc)
      from (
        select area, sum(views)::int as c
        from public.traffic_daily
        where day >= current_date - 29
        group by 1
        order by 2 desc
        limit 8
      ) a
    ), '[]'::jsonb) into top_areas;
  exception when undefined_table then
    traffic_stats := null;
    traffic_series := null;
    top_areas := null;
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
    'traffic', traffic_stats,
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
    ), '[]'::jsonb),
    'traffic_30d', traffic_series,
    'top_areas_30d', top_areas
  ) into stats;

  return stats;
end;
$$;

revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
