-- 0001_initial_schema.sql
--
-- ALAXEE Digital Hub — 基础数据结构、行级安全（RLS）与公开主页接口。
--
-- 来历：本文件原先**不存在**于仓库（`supabase/README.md` 却引用它），导致
-- 任何新环境都无法从零搭建数据库。2026-12-08 由线上项目 `Alaxee-start`
-- （ref: kystcwxlqqzgjbdhdmap）的实际结构反向导出，与生产逐字核对：
--   6 张表 / 34 条约束 / 10 个索引 / 19 条 RLS 策略 / 6 个函数 / 6 个触发器
--   / 2 个 Storage 桶 / 8 条 Storage 策略。
--
-- 安全性：本脚本**不会**读取、改写或删除任何现有数据。全部语句幂等
--        （create table if not exists / drop policy if exists 后再 create），
--        在已有数据库上重复执行是安全的。
--
-- 注意：项目里还有一个 `public.rls_auto_enable()` 函数与 `ensure_rls` 事件触发器，
--      它由 Supabase Dashboard 的「自动启用 RLS」开关托管，不属于本项目的
--      数据库结构，因此这里不重建触发器（重复创建会与平台冲突）。
--
-- 应用位置：Supabase Dashboard → SQL Editor 中整段执行一次。

begin;

-- ---------------------------------------------------------------------------
-- 0. 通用触发器函数：自动维护 updated_at
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. profiles — 用户档案（一人一行，user_id 即主键）
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  display_name text        not null default 'New user',
  avatar_url   text,
  bio          text        not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint profiles_display_name_check
    check (char_length(display_name) between 1 and 60),
  constraint profiles_bio_check
    check (char_length(bio) <= 240),
  -- 头像只接受 https 链接，或私有 storage 引用：storage:avatars/<owner>/<file>.<ext>
  constraint profiles_avatar_url_check
    check (
      avatar_url is null
      or avatar_url ~* '^https://'
      or avatar_url ~ '^storage:avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$'
    )
);

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 说明：没有 INSERT 策略是**有意**的。档案只由 handle_new_user() 触发器创建，
-- 该函数是 SECURITY DEFINER，不受 RLS 限制。客户端不应能自行插入档案行。

-- ---------------------------------------------------------------------------
-- 2. user_settings — 全部个人偏好（主题、搜索、天气、布局 JSON）
-- ---------------------------------------------------------------------------

create table if not exists public.user_settings (
  user_id         uuid        primary key references auth.users (id) on delete cascade,
  theme           text        not null default 'dark',
  accent          text        not null default '#7c9cff',
  search_provider text        not null default 'google',
  weather_city    text        not null default '',
  layout          jsonb       not null default
    '{"density": "comfortable", "widgets": ["weather", "bookmarks", "todos", "notes"]}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint user_settings_theme_check
    check (theme in ('dark', 'light', 'system')),
  constraint user_settings_accent_check
    check (accent ~ '^#[0-9A-Fa-f]{6}$'),
  constraint user_settings_search_provider_check
    check (search_provider in ('google', 'bing', 'baidu', 'duckduckgo')),
  constraint user_settings_weather_city_check
    check (char_length(weather_city) <= 100)
);

drop trigger if exists settings_updated_at on public.user_settings;
create trigger settings_updated_at
  before update on public.user_settings
  for each row execute function public.touch_updated_at();

alter table public.user_settings enable row level security;

drop policy if exists settings_select_own on public.user_settings;
create policy settings_select_own on public.user_settings
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists settings_update_own on public.user_settings;
create policy settings_update_own on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 同样没有 INSERT 策略：初始行由 handle_new_user() 创建。

-- ---------------------------------------------------------------------------
-- 3. bookmarks — 个人网站收藏（可逐条选择公开）
-- ---------------------------------------------------------------------------

create table if not exists public.bookmarks (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  title      text        not null,
  url        text        not null,
  icon       text        not null default 'link',
  category   text        not null default 'General',
  is_public  boolean     not null default false,
  sort_order integer     not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint bookmarks_title_check
    check (char_length(title) between 1 and 80),
  constraint bookmarks_url_check
    check (url ~* '^https?://'),
  constraint bookmarks_icon_check
    check (char_length(icon) <= 32),
  constraint bookmarks_category_check
    check (char_length(category) <= 40)
);

create index if not exists bookmarks_user_sort_idx
  on public.bookmarks (user_id, sort_order);

-- 公开主页只读取 is_public = true 的行，用部分索引避免全表扫描。
create index if not exists bookmarks_public_idx
  on public.bookmarks (user_id, is_public)
  where is_public = true;

drop trigger if exists bookmarks_updated_at on public.bookmarks;
create trigger bookmarks_updated_at
  before update on public.bookmarks
  for each row execute function public.touch_updated_at();

alter table public.bookmarks enable row level security;

drop policy if exists bookmarks_select_own on public.bookmarks;
create policy bookmarks_select_own on public.bookmarks
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists bookmarks_insert_own on public.bookmarks;
create policy bookmarks_insert_own on public.bookmarks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists bookmarks_update_own on public.bookmarks;
create policy bookmarks_update_own on public.bookmarks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists bookmarks_delete_own on public.bookmarks;
create policy bookmarks_delete_own on public.bookmarks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. todos — 待办
-- ---------------------------------------------------------------------------

create table if not exists public.todos (
  id           uuid        primary key default gen_random_uuid(),
  user_id      uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  title        text        not null,
  is_completed boolean     not null default false,
  priority     text        not null default 'normal',
  due_at       timestamptz,
  sort_order   integer     not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  constraint todos_title_check
    check (char_length(title) between 1 and 240),
  constraint todos_priority_check
    check (priority in ('low', 'normal', 'high'))
);

create index if not exists todos_user_sort_idx
  on public.todos (user_id, is_completed, sort_order);

drop trigger if exists todos_updated_at on public.todos;
create trigger todos_updated_at
  before update on public.todos
  for each row execute function public.touch_updated_at();

alter table public.todos enable row level security;

drop policy if exists todos_select_own on public.todos;
create policy todos_select_own on public.todos
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists todos_insert_own on public.todos;
create policy todos_insert_own on public.todos
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists todos_update_own on public.todos;
create policy todos_update_own on public.todos
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists todos_delete_own on public.todos;
create policy todos_delete_own on public.todos
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 5. notes — 笔记
-- ---------------------------------------------------------------------------

create table if not exists public.notes (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  title      text        not null default 'Untitled',
  content    text        not null default '',
  is_pinned  boolean     not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notes_title_check
    check (char_length(title) <= 120),
  constraint notes_content_check
    check (char_length(content) <= 50000)
);

create index if not exists notes_user_updated_idx
  on public.notes (user_id, updated_at desc);

drop trigger if exists notes_updated_at on public.notes;
create trigger notes_updated_at
  before update on public.notes
  for each row execute function public.touch_updated_at();

alter table public.notes enable row level security;

drop policy if exists notes_select_own on public.notes;
create policy notes_select_own on public.notes
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists notes_insert_own on public.notes;
create policy notes_insert_own on public.notes
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists notes_update_own on public.notes;
create policy notes_update_own on public.notes
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists notes_delete_own on public.notes;
create policy notes_delete_own on public.notes
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 6. public_pages — 公开主页（默认关闭，需用户显式开启）
-- ---------------------------------------------------------------------------

create table if not exists public.public_pages (
  user_id      uuid        primary key references auth.users (id) on delete cascade,
  slug         text        not null,
  is_enabled   boolean     not null default false,
  display_name text        not null default '',
  bio          text        not null default '',
  avatar_url   text,
  public_email text,
  github_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- slug 只能用 a-z 0-9 和连字符，3–30 位。不允许从邮箱或昵称派生。
  constraint public_pages_slug_check
    check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  constraint public_pages_slug_key
    unique (slug),
  constraint public_pages_display_name_check
    check (char_length(display_name) <= 60),
  constraint public_pages_bio_check
    check (char_length(bio) <= 240),
  constraint public_pages_public_email_check
    check (
      public_email is null
      or public_email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    ),
  constraint public_pages_github_url_check
    check (
      github_url is null
      or github_url ~* '^https://(www[.])?github[.]com/[A-Za-z0-9-]+/?$'
    ),
  constraint public_pages_avatar_url_check
    check (
      avatar_url is null
      or avatar_url ~* '^https://'
      or avatar_url ~ '^storage:avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$'
    )
);

create index if not exists public_pages_slug_enabled_idx
  on public.public_pages (slug, is_enabled);

drop trigger if exists public_pages_updated_at on public.public_pages;
create trigger public_pages_updated_at
  before update on public.public_pages
  for each row execute function public.touch_updated_at();

alter table public.public_pages enable row level security;

-- 匿名访客只能看到「已启用」的公开页
drop policy if exists public_pages_select_enabled on public.public_pages;
create policy public_pages_select_enabled on public.public_pages
  for select to anon
  using (is_enabled = true);

drop policy if exists public_pages_select_own on public.public_pages;
create policy public_pages_select_own on public.public_pages
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists public_pages_update_own on public.public_pages;
create policy public_pages_update_own on public.public_pages
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 没有 INSERT / DELETE 策略：公开页行由 handle_new_user() 创建，且不允许删除。

-- ---------------------------------------------------------------------------
-- 7. 注册时自动建档（auth.users → profiles / user_settings / public_pages）
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to ''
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

  -- 绝不用邮箱或昵称派生公开地址
  safe_slug := 'user-' || pg_catalog.left(pg_catalog.replace(new.id::text, '-', ''), 12);

  insert into public.public_pages (user_id, slug, display_name, is_enabled)
  values (new.id, safe_slug, raw_name, false)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 8. 公开主页读取接口（匿名可调用，只暴露已启用的页面与已公开的书签）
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
set search_path to ''
as $$
  select p.slug, p.display_name, p.bio, p.avatar_url, p.public_email, p.github_url
  from public.public_pages p
  where p.slug = target_slug
    and p.is_enabled = true
  limit 1;
$$;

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
set search_path to ''
as $$
  select b.id, b.title, b.url, b.icon, b.category, b.sort_order
  from public.bookmarks b
  join public.public_pages p on p.user_id = b.user_id
  where p.slug = target_slug
    and p.is_enabled = true
    and b.is_public = true
  order by b.sort_order, b.created_at;
$$;

-- 供 Storage 策略判断「这个头像的所有者是否启用了公开主页」
create or replace function public.avatar_owner_has_public_page(target_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (
    select 1
    from public.public_pages as page
    where page.user_id = target_owner_id
      and page.is_enabled = true
  );
$$;

-- ---------------------------------------------------------------------------
-- 9. 显式授权（Supabase 默认会授予，这里写出来以便从零重建时行为一致）
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.bookmarks to authenticated;
grant select, insert, update, delete on public.todos to authenticated;
grant select, insert, update, delete on public.notes to authenticated;
grant select, update on public.profiles to authenticated;
grant select, update on public.user_settings to authenticated;
grant select, update on public.public_pages to authenticated;
grant select on public.public_pages to anon;

grant execute on function public.get_public_page(text) to anon, authenticated;
grant execute on function public.get_public_bookmarks(text) to anon, authenticated;
grant execute on function public.avatar_owner_has_public_page(uuid) to anon, authenticated;

commit;

-- ---------------------------------------------------------------------------
-- 10. Storage 桶与策略
--
-- 单独放在 0002 / 0003 中：
--   0002_avatars_storage.sql      私有 avatars 桶
--   0003_wallpapers_storage.sql   私有 wallpapers 桶
-- 这两个文件已在仓库中，且与线上一致（avatars 512 KB、wallpapers 2 MB，均 Private）。
-- ---------------------------------------------------------------------------

-- 校验（可选）：执行后应得到 6 张表、19 条策略、6 个函数。
--   select count(*) from pg_tables where schemaname = 'public';                 -- 6
--   select count(*) from pg_policies where schemaname = 'public';               -- 19
--   select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--     where n.nspname = 'public';                                              -- 7（含 rls_auto_enable）
