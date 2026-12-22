-- SmartResume optional cloud sync: one row per document per user.
-- Run in the Supabase SQL editor (or `supabase db push`). Safe to run again.

create table if not exists public.documents (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('resume', 'job', 'letter')),
  id         text        not null check (char_length(id) between 1 and 100),
  -- null once the document has been deleted
  data       jsonb,
  -- when the document last changed, according to the device that changed it
  updated_at timestamptz not null,
  deleted    boolean     not null default false,
  primary key (user_id, kind, id),
  constraint documents_data_matches_deleted check (deleted = (data is null)),
  constraint documents_size check (data is null or octet_length(data::text) <= 1048576)
);

-- Row Level Security: a signed-in user can only ever see and change their own rows.
alter table public.documents enable row level security;

drop policy if exists "read own documents" on public.documents;
create policy "read own documents" on public.documents
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "add own documents" on public.documents;
create policy "add own documents" on public.documents
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "change own documents" on public.documents;
create policy "change own documents" on public.documents
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "remove own documents" on public.documents;
create policy "remove own documents" on public.documents
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Table privileges are checked before RLS: signed-out visitors get nothing at all.
revoke all on table public.documents from anon, authenticated;
grant select, insert, update, delete on table public.documents to authenticated;

-- A device that has been offline must not overwrite a newer copy.
create or replace function public.documents_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.updated_at < old.updated_at then
    return null; -- skip this update
  end if;
  return new;
end;
$$;

drop trigger if exists documents_keep_newest on public.documents;
create trigger documents_keep_newest before update on public.documents
  for each row execute function public.documents_keep_newest();

-- Keeps one account from filling the database (the free tier is 500 MB).
create or replace function public.documents_limit_per_user() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.documents d where d.user_id = new.user_id) >= 2000
     and not exists (select 1 from public.documents d where d.user_id = new.user_id and d.kind = new.kind and d.id = new.id)
  then
    raise exception 'document limit reached' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists documents_limit_per_user on public.documents;
create trigger documents_limit_per_user before insert on public.documents
  for each row execute function public.documents_limit_per_user();
