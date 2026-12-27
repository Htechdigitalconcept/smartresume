-- SmartResume user reviews: signed-in users rate the app; reviews show on the
-- homepage carousel. Run in the Supabase SQL editor (or `supabase db push`).
-- Safe to run again. Requires is_admin() from 20261226000000_admin_stats.sql.

-- The reviews read policy evaluates is_admin() for signed-out visitors too.
grant execute on function public.is_admin() to anon;

create table if not exists public.reviews (
  id          uuid        primary key default gen_random_uuid(),
  user_id     uuid        not null unique references auth.users (id) on delete cascade,
  author_name text        not null check (char_length(author_name) between 1 and 80),
  rating      int         not null check (rating between 1 and 5),
  message     text        not null check (char_length(message) between 1 and 1000),
  -- Owner moderation: hidden reviews never show on the homepage.
  hidden      boolean     not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.reviews enable row level security;

drop policy if exists "read visible reviews" on public.reviews;
create policy "read visible reviews" on public.reviews
  for select to anon, authenticated
  using (not hidden or public.is_admin());

drop policy if exists "admin moderates reviews" on public.reviews;
create policy "admin moderates reviews" on public.reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "remove own or moderated reviews" on public.reviews;
create policy "remove own or moderated reviews" on public.reviews
  for delete to authenticated using ((select auth.uid()) = user_id or public.is_admin());

-- No direct inserts: reviews are written only through submit_review().
revoke all on table public.reviews from public;
grant select on table public.reviews to anon, authenticated;
grant update, delete on table public.reviews to authenticated;

-- One review per account. Submitting again updates the existing review;
-- the display name is taken from the account (never from client input).
create or replace function public.submit_review(p_rating int, p_message text) returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  uid     uuid := (select auth.uid());
  display text;
  saved   jsonb;
begin
  if uid is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'rating must be between 1 and 5' using errcode = '22023';
  end if;
  if p_message is null or char_length(btrim(p_message)) < 1 or char_length(p_message) > 1000 then
    raise exception 'review must be 1 to 1000 characters' using errcode = '22023';
  end if;

  select coalesce(
    nullif(btrim(raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(raw_user_meta_data ->> 'name'), ''),
    split_part(email, '@', 1)
  ) into display
  from auth.users
  where id = uid;

  insert into public.reviews (user_id, author_name, rating, message)
  values (uid, display, p_rating, btrim(p_message))
  on conflict (user_id) do update
    set rating = excluded.rating,
        message = excluded.message,
        author_name = excluded.author_name,
        updated_at = now()
  returning to_jsonb(public.reviews) into saved;

  return saved;
end;
$$;

revoke all on function public.submit_review(int, text) from public, anon;
grant execute on function public.submit_review(int, text) to authenticated;

-- Headline numbers for the carousel header: count + average of visible reviews.
create or replace function public.review_summary() returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'count', (select count(*) from public.reviews where not hidden),
    'average', coalesce((select round(avg(rating)::numeric, 1) from public.reviews where not hidden), 0)
  );
$$;

revoke all on function public.review_summary() from public;
grant execute on function public.review_summary() to anon, authenticated;
