-- Alaxee Start 0.1.1: secure initial schema for a fresh Supabase project.
-- Run once in Supabase SQL Editor. This does not touch legacy Cloudflare data.

BEGIN;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New user'
    check (char_length(display_name) between 1 and 60),
  avatar_url text
    check (avatar_url is null or avatar_url ~* '^https://'),
  bio text not null default '' check (char_length(bio) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  accent text not null default '#7c9cff'
    check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  search_provider text not null default 'google'
    check (search_provider in ('google', 'bing', 'baidu', 'duckduckgo')),
  weather_city text not null default '' check (char_length(weather_city) <= 100),
  layout jsonb not null default '{"density":"comfortable","widgets":["weather","bookmarks","todos","notes"]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  url text not null check (url ~* '^https?://'),
  icon text not null default 'link' check (char_length(icon) <= 32),
  category text not null default 'General' check (char_length(category) <= 40),
  is_public boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  is_completed boolean not null default false,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default 'Untitled' check (char_length(title) <= 120),
  content text not null default '' check (char_length(content) <= 50000),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only fields explicitly intended for publication live in this table.
create table if not exists public.public_pages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique
    check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  is_enabled boolean not null default false,
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 240),
  avatar_url text check (avatar_url is null or avatar_url ~* '^https://'),
  public_email text check (
    public_email is null or public_email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  ),
  github_url text check (
    github_url is null or github_url ~* '^https://(www[.])?github[.]com/[A-Za-z0-9-]+/?$'
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookmarks_user_sort_idx on public.bookmarks(user_id, sort_order);
create index if not exists bookmarks_public_idx on public.bookmarks(user_id, is_public) where is_public = true;
create index if not exists todos_user_sort_idx on public.todos(user_id, is_completed, sort_order);
create index if not exists notes_user_updated_idx on public.notes(user_id, updated_at desc);
create index if not exists public_pages_slug_enabled_idx on public.public_pages(slug, is_enabled);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  raw_name text;
  safe_slug text;
begin
  raw_name := coalesce(
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(pg_catalog.split_part(coalesce(new.email, ''), '@', 1), ''),
    'New user'
  );
  raw_name := pg_catalog.left(raw_name, 60);

  insert into public.profiles (user_id, display_name)
  values (new.id, raw_name)
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  -- Do not derive a public URL slug from the email address or display name.
  safe_slug := 'user-' || pg_catalog.left(pg_catalog.replace(new.id::text, '-', ''), 12);

  insert into public.public_pages (user_id, slug, display_name, is_enabled)
  values (new.id, safe_slug, raw_name, false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();
drop trigger if exists settings_updated_at on public.user_settings;
create trigger settings_updated_at before update on public.user_settings
for each row execute function public.touch_updated_at();
drop trigger if exists bookmarks_updated_at on public.bookmarks;
create trigger bookmarks_updated_at before update on public.bookmarks
for each row execute function public.touch_updated_at();
drop trigger if exists todos_updated_at on public.todos;
create trigger todos_updated_at before update on public.todos
for each row execute function public.touch_updated_at();
drop trigger if exists notes_updated_at on public.notes;
create trigger notes_updated_at before update on public.notes
for each row execute function public.touch_updated_at();
drop trigger if exists public_pages_updated_at on public.public_pages;
create trigger public_pages_updated_at before update on public.public_pages
for each row execute function public.touch_updated_at();
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.bookmarks enable row level security;
alter table public.todos enable row level security;
alter table public.notes enable row level security;
alter table public.public_pages enable row level security;

-- Policies: authenticated users manage only their own private rows.
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists settings_select_own on public.user_settings;
create policy settings_select_own on public.user_settings for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists settings_update_own on public.user_settings;
create policy settings_update_own on public.user_settings for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists bookmarks_select_owner_or_public on public.bookmarks;
drop policy if exists bookmarks_select_own on public.bookmarks;
create policy bookmarks_select_own on public.bookmarks for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists bookmarks_insert_own on public.bookmarks;
create policy bookmarks_insert_own on public.bookmarks for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists bookmarks_update_own on public.bookmarks;
create policy bookmarks_update_own on public.bookmarks for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
drop policy if exists bookmarks_delete_own on public.bookmarks;
create policy bookmarks_delete_own on public.bookmarks for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists todos_select_own on public.todos;
create policy todos_select_own on public.todos for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists todos_insert_own on public.todos;
create policy todos_insert_own on public.todos for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists todos_update_own on public.todos;
create policy todos_update_own on public.todos for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
drop policy if exists todos_delete_own on public.todos;
create policy todos_delete_own on public.todos for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists notes_select_own on public.notes;
create policy notes_select_own on public.notes for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists notes_insert_own on public.notes;
create policy notes_insert_own on public.notes for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists notes_update_own on public.notes;
create policy notes_update_own on public.notes for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
drop policy if exists notes_delete_own on public.notes;
create policy notes_delete_own on public.notes for delete to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists public_pages_select_enabled_or_own on public.public_pages;
drop policy if exists public_pages_select_enabled on public.public_pages;
create policy public_pages_select_enabled on public.public_pages for select to anon
using (is_enabled = true);
drop policy if exists public_pages_select_enabled_or_own_authenticated on public.public_pages;
drop policy if exists public_pages_select_own on public.public_pages;
create policy public_pages_select_own on public.public_pages for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists public_pages_update_own on public.public_pages;
create policy public_pages_update_own on public.public_pages for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Public profile API: expose only explicitly public fields for an enabled slug.
-- SECURITY DEFINER is narrowly scoped and never returns the internal user UUID.
create or replace function public.get_public_page(target_slug text)
returns table (
  slug text,
  display_name text,
  bio text,
  avatar_url text,
  public_email text,
  github_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.slug, p.display_name, p.bio, p.avatar_url, p.public_email, p.github_url
  from public.public_pages p
  where p.slug = target_slug
    and p.is_enabled = true
  limit 1;
$$;

-- Public read API: return only public bookmarks for an enabled slug.
-- SECURITY DEFINER is tightly scoped: empty search_path, fully-qualified tables,
-- one slug parameter, and an explicit is_enabled/is_public predicate.
create or replace function public.get_public_bookmarks(target_slug text)
returns table (
  id uuid,
  title text,
  url text,
  icon text,
  category text,
  sort_order integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.title, b.url, b.icon, b.category, b.sort_order
  from public.bookmarks b
  join public.public_pages p on p.user_id = b.user_id
  where p.slug = target_slug
    and p.is_enabled = true
    and b.is_public = true
  order by b.sort_order, b.created_at;
$$;

-- Least-privilege grants. RLS policies and SQL privileges are both required.
revoke all privileges on table
  public.profiles,
  public.user_settings,
  public.bookmarks,
  public.todos,
  public.notes,
  public.public_pages
from public, anon, authenticated;

revoke create on schema public from public, anon, authenticated;
grant usage on schema public to anon, authenticated;

grant select, update on public.profiles to authenticated;
grant select, update on public.user_settings to authenticated;
grant select, insert, update, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.todos to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, update on public.public_pages to authenticated;
-- Anonymous users may see only safe public-page columns, never the internal auth user UUID.
grant select (slug, is_enabled, display_name, bio, avatar_url, public_email, github_url)
  on public.public_pages to anon;
-- Future public tables created by the migration owner must be explicitly granted too.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke execute on functions from public;

-- Only the constrained public-bookmark RPC is callable by browser roles.
revoke all on function public.get_public_page(text) from public, anon, authenticated;
grant execute on function public.get_public_page(text) to anon, authenticated;
revoke all on function public.get_public_bookmarks(text) from public, anon, authenticated;
grant execute on function public.get_public_bookmarks(text) to anon, authenticated;

-- Trigger functions are not intended to be callable through the client API.
revoke all on function public.touch_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

COMMIT;
