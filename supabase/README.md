# Supabase 配置说明

`migrations/0002_avatars_storage.sql` 使用 `public.avatar_owner_has_public_page(uuid)` 作为安全定义者辅助函数。不要把项目自定义函数放进 Supabase 管理的 `storage` schema。Storage bucket 和对象策略仍按原方案配置，bucket 保持私有。
