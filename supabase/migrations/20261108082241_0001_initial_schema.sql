-- Recovered from applied Supabase migration history 20261108082241 (0001_initial_schema).
-- Keep the 14-digit version in this filename stable.
-- Supabase Branching provides the transaction boundary; do not add BEGIN/COMMIT.

-- ALAXEE Start base application schema.
-- This migration contains schema and security definitions only.
-- It intentionally creates no Auth users, application rows, Storage objects, or sample data.
-- Supabase-managed auth/storage schemas are referenced but never created or altered here.



-- ---------------------------------------------------------------------------
-- Core account tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  user_id uuid not null,
  display_name text not null default 'New user',
  avatar_url text,
  bio text not null default '',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint profiles_pkey primary key (user_id),
  constraint profiles_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint profiles_display_name_check check (
    char_length(display_name) >= 1 and char_length(display_name) <= 60
  ),
  constraint profiles_bio_check check (char_length(bio) <= 240)
);

create table public.user_settings (
  user_id uuid not null,
  theme text not null default 'dark',
  accent text not null default '#7c9cff',
  search_provider text not null default 'google',
  weather_city text not null default '',
  layout jsonb not null default
    '{"density":"comfortable","widgets":["weather","bookmarks","todos","notes"]}'::jsonb,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint user_settings_pkey primary key (user_id),
  constraint user_settings_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint user_settings_theme_check check (
    theme = any (array['dark'::text, 'light'::text, 'system'::text])
  ),
  constraint user_settings_accent_check check (
    accent ~ '^#[0-9A-Fa-f]{6}$'::text
  ),
  constraint user_settings_search_provider_check check (
    search_provider = any (
      array['google'::text, 'bing'::text, 'baidu'::text, 'duckduckgo'::text]
    )
  ),
  constraint user_settings_weather_city_check check (char_length(weather_city) <= 100)
);

-- ---------------------------------------------------------------------------
-- Home content tables
-- ---------------------------------------------------------------------------

create table public.bookmarks (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null,
  url text not null,
  icon text not null default 'link',
  category text not null default 'General',
  is_public boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint bookmarks_pkey primary key (id),
  constraint bookmarks_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint bookmarks_title_check check (
    char_length(title) >= 1 and char_length(title) <= 80
  ),
  constraint bookmarks_url_check check (url ~* '^https?://'::text),
  constraint bookmarks_icon_check check (char_length(icon) <= 32),
  constraint bookmarks_category_check check (char_length(category) <= 40)
);

create table public.todos (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null,
  is_completed boolean not null default false,
  priority text not null default 'normal',
  due_at timestamp with time zone,
  sort_order integer not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint todos_pkey primary key (id),
  constraint todos_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint todos_title_check check (
    char_length(title) >= 1 and char_length(title) <= 240
  ),
  constraint todos_priority_check check (
    priority = any (array['low'::text, 'normal'::text, 'high'::text])
  )
);

create table public.notes (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  title text not null default 'Untitled',
  content text not null default '',
  is_pinned boolean not null default false,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint notes_pkey primary key (id),
  constraint notes_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint notes_title_check check (char_length(title) <= 120),
  constraint notes_content_check check (char_length(content) <= 50000)
);

-- ---------------------------------------------------------------------------
-- Public profile pages
-- ---------------------------------------------------------------------------

create table public.public_pages (
  user_id uuid not null,
  slug text not null,
  is_enabled boolean not null default false,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  public_email text,
  github_url text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint public_pages_pkey primary key (user_id),
  constraint public_pages_user_id_fkey foreign key (user_id)
    references auth.users (id) on delete cascade,
  constraint public_pages_slug_key unique (slug),
  constraint public_pages_slug_check check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'::text),
  constraint public_pages_display_name_check check (char_length(display_name) <= 60),
  constraint public_pages_bio_check check (char_length(bio) <= 240),
  constraint public_pages_public_email_check check (
    public_email is null
    or public_email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'::text
  ),
  constraint public_pages_github_url_check check (
    github_url is null
    or github_url ~* '^https://(www[.])?github[.]com/[A-Za-z0-9-]+/?$'::text
  )
);

-- Avatar storage-reference constraints are added by the existing 0002 migration.

-- ---------------------------------------------------------------------------
-- Supporting indexes (primary-key / unique indexes are created above)
-- ---------------------------------------------------------------------------

create index bookmarks_public_idx
  on public.bookmarks using btree (user_id, is_public)
  where is_public = true;

create index bookmarks_user_sort_idx
  on public.bookmarks using btree (user_id, sort_order);

create index notes_user_updated_idx
  on public.notes using btree (user_id, updated_at desc);

create index public_pages_slug_enabled_idx
  on public.public_pages using btree (slug, is_enabled);

create index todos_user_sort_idx
  on public.todos using btree (user_id, is_completed, sort_order);

-- ---------------------------------------------------------------------------
-- Timestamp maintenance
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

revoke all on function public.touch_updated_at() from public;

create trigger profiles_updated_at
before update on public.profiles
for each row execute function public.touch_updated_at();

create trigger settings_updated_at
before update on public.user_settings
for each row execute function public.touch_updated_at();

create trigger bookmarks_updated_at
before update on public.bookmarks
for each row execute function public.touch_updated_at();

create trigger todos_updated_at
before update on public.todos
for each row execute function public.touch_updated_at();

create trigger notes_updated_at
before update on public.notes
for each row execute function public.touch_updated_at();

create trigger public_pages_updated_at
before update on public.public_pages
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auth lifecycle: create default account records only when Auth creates a user.
-- No Auth users or application records are created by this migration itself.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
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

  -- Never derive a public URL slug from the email address or display name.
  safe_slug := 'user-' || pg_catalog.left(pg_catalog.replace(new.id::text, '-', ''), 12);

  insert into public.public_pages (user_id, slug, display_name, is_enabled)
  values (new.id, safe_slug, raw_name, false)
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

revoke all on function public.handle_new_user() from public;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Public read-only RPCs. They are SECURITY DEFINER by design and expose only
-- enabled public pages / explicitly public bookmarks.
-- ---------------------------------------------------------------------------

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
as $function$
  select p.slug, p.display_name, p.bio, p.avatar_url, p.public_email, p.github_url
  from public.public_pages p
  where p.slug = target_slug
    and p.is_enabled = true
  limit 1;
$function$;

revoke all on function public.get_public_page(text) from public;
grant execute on function public.get_public_page(text) to anon, authenticated;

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
as $function$
  select b.id, b.title, b.url, b.icon, b.category, b.sort_order
  from public.bookmarks b
  join public.public_pages p on p.user_id = b.user_id
  where p.slug = target_slug
    and p.is_enabled = true
    and b.is_public = true
  order by b.sort_order, b.created_at;
$function$;

revoke all on function public.get_public_bookmarks(text) from public;
grant execute on function public.get_public_bookmarks(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Table privileges and row-level security.
-- No anonymous direct table access is granted; enabled public data is exposed
-- only through the two narrowly scoped RPCs above.
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table
  public.bookmarks, public.todos, public.notes
to authenticated;

grant select, update on table
  public.profiles, public.user_settings, public.public_pages
to authenticated;

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.bookmarks enable row level security;
alter table public.todos enable row level security;
alter table public.notes enable row level security;
alter table public.public_pages enable row level security;

create policy profiles_select_own
on public.profiles for select to authenticated
using ((select auth.uid()) = user_id);

create policy profiles_update_own
on public.profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy settings_select_own
on public.user_settings for select to authenticated
using ((select auth.uid()) = user_id);

create policy settings_update_own
on public.user_settings for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy bookmarks_select_own
on public.bookmarks for select to authenticated
using ((select auth.uid()) = user_id);

create policy bookmarks_insert_own
on public.bookmarks for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy bookmarks_update_own
on public.bookmarks for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy bookmarks_delete_own
on public.bookmarks for delete to authenticated
using ((select auth.uid()) = user_id);

create policy todos_select_own
on public.todos for select to authenticated
using ((select auth.uid()) = user_id);

create policy todos_insert_own
on public.todos for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy todos_update_own
on public.todos for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy todos_delete_own
on public.todos for delete to authenticated
using ((select auth.uid()) = user_id);

create policy notes_select_own
on public.notes for select to authenticated
using ((select auth.uid()) = user_id);

create policy notes_insert_own
on public.notes for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy notes_update_own
on public.notes for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy notes_delete_own
on public.notes for delete to authenticated
using ((select auth.uid()) = user_id);

create policy public_pages_select_enabled
on public.public_pages for select to anon
using (is_enabled = true);

create policy public_pages_select_own
on public.public_pages for select to authenticated
using ((select auth.uid()) = user_id);

create policy public_pages_update_own
on public.public_pages for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Automatically enable RLS on future public tables, matching the source project.
create or replace function public.rls_auto_enable()
returns event_trigger
language plpgsql
security definer
set search_path = 'pg_catalog'
as $function$
declare
  cmd record;
  tbl name;
begin
  for cmd in
    select *
    from pg_event_trigger_ddl_commands()
    where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      and object_type in ('table', 'partitioned table')
  loop
    if cmd.schema_name is not null
      and cmd.schema_name = 'public'
      and cmd.schema_name not in ('pg_catalog', 'information_schema')
      and cmd.schema_name not like 'pg_toast%'
      and cmd.schema_name not like 'pg_temp%'
    then
      begin
        select c.relname into tbl
        from pg_catalog.pg_class c
        where c.oid = cmd.objid;

        execute format(
          'alter table if exists %I.%I enable row level security',
          cmd.schema_name,
          tbl
        );
        raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      exception
        when others then
          raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      end;
    else
      raise log 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)',
        cmd.object_identity, cmd.schema_name;
    end if;
  end loop;
end;
$function$;

revoke all on function public.rls_auto_enable() from public;

create event trigger ensure_rls
on ddl_command_end
when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
execute function public.rls_auto_enable();
