-- Recovered from applied Supabase migration history 20261108082306 (0002_avatars_storage).
-- Keep the 14-digit version in this filename stable.
-- Supabase Branching provides the transaction boundary; do not add BEGIN/COMMIT.

-- Alaxee Start v0.9.1：私有头像文件存储
-- Applied by the Supabase migration runner; do not execute manually in SQL Editor.
-- 头像上传到私有 Storage；数据库只保存 storage:avatars/... 文件引用。
-- 只有本人能读取自己的头像；仅当公开主页已启用时，访客才可以读取对应头像。



insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  false,
  524288,
  array['image/webp', 'image/png', 'image/jpeg']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.profiles drop constraint if exists profiles_avatar_url_check;
alter table public.profiles add constraint profiles_avatar_url_check check (
  avatar_url is null
  or avatar_url ~* '^https://'
  or avatar_url ~ '^storage:avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$'
);

alter table public.public_pages drop constraint if exists public_pages_avatar_url_check;
alter table public.public_pages add constraint public_pages_avatar_url_check check (
  avatar_url is null
  or avatar_url ~* '^https://'
  or avatar_url ~ '^storage:avatars/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|png|jpg)$'
);

-- Supabase 管理 storage schema，不允许项目创建自定义 storage 函数。
-- 辅助函数放在 public schema，并使用 SECURITY DEFINER，避免访客直接读取
-- public_pages.user_id。
create or replace function public.avatar_owner_has_public_page(target_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.public_pages as page
    where page.user_id = target_owner_id
      and page.is_enabled = true
  );
$function$;

revoke all on function public.avatar_owner_has_public_page(uuid) from public;
grant execute on function public.avatar_owner_has_public_page(uuid) to anon, authenticated;

drop policy if exists "Alaxee avatars read owner or enabled page" on storage.objects;
drop policy if exists "Alaxee avatars owner insert" on storage.objects;
drop policy if exists "Alaxee avatars owner update" on storage.objects;
drop policy if exists "Alaxee avatars owner delete" on storage.objects;

create policy "Alaxee avatars read owner or enabled page"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'avatars'
  and (
    (select auth.uid())::text = (storage.foldername(name))[1]
    or case
      when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.avatar_owner_has_public_page(((storage.foldername(name))[1])::uuid)
      else false
    end
  )
);

create policy "Alaxee avatars owner insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Alaxee avatars owner update"
on storage.objects for update to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Alaxee avatars owner delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
