-- SmartResume owner console Phase 2: per-user activity in the users list.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.
--
-- Extends admin_users() with counts-only activity per account:
--   resumes / jobs / letters   non-deleted documents of each kind (counts
--                              only — document content is never exposed)
--   reviewed                   the account has written a review
--   onboarded                  the account finished the new-user onboarding
--                              (onboarded_at in user metadata)
-- The reviews lookup is exception-guarded: if the reviews migration has not
-- run yet, `reviewed` simply reports false instead of failing the list.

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

  begin
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'email', u.email,
        'created_at', u.created_at,
        'last_sign_in_at', u.last_sign_in_at,
        'provider', u.raw_app_meta_data ->> 'provider',
        'resumes', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'resume' and not d.deleted),
        'jobs', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'job' and not d.deleted),
        'letters', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'letter' and not d.deleted),
        'reviewed', exists (select 1 from public.reviews r where r.user_id = u.id),
        'onboarded', u.raw_user_meta_data ->> 'onboarded_at' is not null
      ) order by u.created_at desc
    ), '[]'::jsonb)
    into users
    from (
      select id, email, created_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data
      from auth.users
      order by created_at desc
      limit 500
    ) u;
  exception when undefined_table then
    -- Reviews table not created yet: same list, reviewed always false.
    select coalesce(jsonb_agg(
      jsonb_build_object(
        'email', u.email,
        'created_at', u.created_at,
        'last_sign_in_at', u.last_sign_in_at,
        'provider', u.raw_app_meta_data ->> 'provider',
        'resumes', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'resume' and not d.deleted),
        'jobs', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'job' and not d.deleted),
        'letters', (select count(*) from public.documents d where d.user_id = u.id and d.kind = 'letter' and not d.deleted),
        'reviewed', false,
        'onboarded', u.raw_user_meta_data ->> 'onboarded_at' is not null
      ) order by u.created_at desc
    ), '[]'::jsonb)
    into users
    from (
      select id, email, created_at, last_sign_in_at, raw_app_meta_data, raw_user_meta_data
      from auth.users
      order by created_at desc
      limit 500
    ) u;
  end;

  return users;
end;
$$;

revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;
