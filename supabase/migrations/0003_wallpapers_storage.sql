-- Alaxee Start v1.0：用户自定义壁纸私有存储
-- 在 Supabase Dashboard → SQL Editor 中运行一次。
-- 壁纸仅允许所属账号读取，不会因公开主页开启而变成公开文件。

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'wallpapers',
  'wallpapers',
  false,
  2097152,
  array['image/webp']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Alaxee wallpaper owner read" on storage.objects;
drop policy if exists "Alaxee wallpaper owner insert" on storage.objects;
drop policy if exists "Alaxee wallpaper owner update" on storage.objects;
drop policy if exists "Alaxee wallpaper owner delete" on storage.objects;

create policy "Alaxee wallpaper owner read"
on storage.objects for select to authenticated
using (
  bucket_id = 'wallpapers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Alaxee wallpaper owner insert"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'wallpapers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Alaxee wallpaper owner update"
on storage.objects for update to authenticated
using (
  bucket_id = 'wallpapers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'wallpapers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Alaxee wallpaper owner delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'wallpapers'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

commit;
