-- Alaxee Start: initial multi-user schema
-- Run once in Supabase SQL Editor. No legacy data is changed by this migration.

create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'New user' check (char_length(display_name) between 1 and 60),
  avatar_url text,
  bio text not null default '' check (char_length(bio) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  accent text not null default '#7c9cff',
  search_provider text not null default 'google' check (search_provider in ('google', 'bing', 'baidu', 'duckduckgo')),
  weather_city text not null default '',
  layout jsonb not null default '{"density":"comfortable","widgets":["weather","bookmarks","todos","notes"]}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  url text not null check (url ~* '^https?://'),
  icon text not null default 'link',
  category text not null default 'General' check (char_length(category) <= 40),
  is_public boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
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
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled' check (char_length(title) <= 120),
  content text not null default '' check (char_length(content) <= 50000),
  is_pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Only deliberately selected public fields live in this table.
-- Never put private email, private notes, or private settings here.
create table if not exists public.public_pages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  is_enabled boolean not null default false,
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 240),
  avatar_url text,
  public_email text,
  github_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bookmarks_user_sort_idx on public.bookmarks(user_id, sort_order);
create index if not exists bookmarks_public_idx on public.bookmarks(user_id, is_public) where is_public = true;
create index if not exists todos_user_sort_idx on public.todos(user_id, is_completed, sort_order);
create index if not exists notes_user_updated_idx on public.notes(user_id, updated_at desc);
create index if not exists public_pages_slug_enabled_idx on public.public_pages(slug, is_enabled);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_slug text;
  safe_slug text;
begin
  insert into public.profiles (user_id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'New user'))
  on conflict (user_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  base_slug := lower(coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(new.email, '@', 1), 'user'));
  safe_slug := regexp_replace(base_slug, '[^a-z0-9-]', '-', 'g');
  safe_slug := trim(both '-' from safe_slug);
  if length(safe_slug) < 3 then safe_slug := 'user-' || substr(replace(new.id::text, '-', ''), 1, 8); end if;
  safe_slug := substr(safe_slug, 1, 22) || '-' || substr(replace(new.id::text, '-', ''), 1, 6);

  insert into public.public_pages (user_id, slug, display_name, is_enabled)
  values (new.id, safe_slug, coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), split_part(new.email, '@', 1), 'New user'), false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at before update on public.profiles for each row execute procedure public.touch_updated_at();
drop trigger if exists settings_updated_at on public.user_settings;
create trigger settings_updated_at before update on public.user_settings for each row execute procedure public.touch_updated_at();
drop trigger if exists bookmarks_updated_at on public.bookmarks;
create trigger bookmarks_updated_at before update on public.bookmarks for each row execute procedure public.touch_updated_at();
drop trigger if exists todos_updated_at on public.todos;
create trigger todos_updated_at before update on public.todos for each row execute procedure public.touch_updated_at();
drop trigger if exists notes_updated_at on public.notes;
create trigger notes_updated_at before update on public.notes for each row execute procedure public.touch_updated_at();
drop trigger if exists public_pages_updated_at on public.public_pages;
create trigger public_pages_updated_at before update on public.public_pages for each row execute procedure public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.bookmarks enable row level security;
alter table public.todos enable row level security;
alter table public.notes enable row level security;
alter table public.public_pages enable row level security;

-- profiles: private, owner only
create policy "profiles_select_own" on public.profiles for select to authenticated using (auth.uid() = user_id);
create policy "profiles_update_own" on public.profiles for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- settings: private, owner only
create policy "settings_select_own" on public.user_settings for select to authenticated using (auth.uid() = user_id);
create policy "settings_insert_own" on public.user_settings for insert to authenticated with check (auth.uid() = user_id);
create policy "settings_update_own" on public.user_settings for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- bookmarks: owner can CRUD all; anon/authenticated can read only explicitly public bookmarks
create policy "bookmarks_select_owner_or_public" on public.bookmarks for select to anon, authenticated
using (
  auth.uid() = user_id
  or (
    is_public = true
    and exists (
      select 1 from public.public_pages p
      where p.user_id = bookmarks.user_id and p.is_enabled = true
    )
  )
);
create policy "bookmarks_insert_own" on public.bookmarks for insert to authenticated with check (auth.uid() = user_id);
create policy "bookmarks_update_own" on public.bookmarks for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "bookmarks_delete_own" on public.bookmarks for delete to authenticated using (auth.uid() = user_id);

-- todos and notes: strictly private
create policy "todos_select_own" on public.todos for select to authenticated using (auth.uid() = user_id);
create policy "todos_insert_own" on public.todos for insert to authenticated with check (auth.uid() = user_id);
create policy "todos_update_own" on public.todos for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "todos_delete_own" on public.todos for delete to authenticated using (auth.uid() = user_id);

create policy "notes_select_own" on public.notes for select to authenticated using (auth.uid() = user_id);
create policy "notes_insert_own" on public.notes for insert to authenticated with check (auth.uid() = user_id);
create policy "notes_update_own" on public.notes for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "notes_delete_own" on public.notes for delete to authenticated using (auth.uid() = user_id);

-- public_pages contains only fields the user explicitly chooses to publish.
create policy "public_pages_select_enabled_or_own" on public.public_pages for select to anon, authenticated
using (is_enabled = true or auth.uid() = user_id);
create policy "public_pages_insert_own" on public.public_pages for insert to authenticated with check (auth.uid() = user_id);
create policy "public_pages_update_own" on public.public_pages for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- With automatic table exposure disabled, grant only the required table privileges.
grant usage on schema public to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.user_settings to authenticated;
grant select, insert, update, delete on public.bookmarks to authenticated;
grant select on public.bookmarks to anon;
grant select, insert, update, delete on public.todos to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update on public.public_pages to authenticated;
grant select on public.public_pages to anon;
