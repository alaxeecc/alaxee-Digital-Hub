# Supabase 数据库与存储配置

## 迁移文件

- `migrations/0001_initial_schema.sql`：应用基础表、RLS 与公开主页接口。
- `migrations/0002_avatars_storage.sql`：私有头像存储桶与头像读取策略。
- `migrations/0003_wallpapers_storage.sql`：私有壁纸存储桶，仅允许所属账号读取。

每个迁移只需在对应 Supabase 项目执行一次。执行成功后，应保留迁移文件并提交到 GitHub，作为项目数据库结构的版本记录。GitHub CI 只运行测试和前端构建，不会自动执行这些 SQL。

## 壁纸安全原则

`wallpapers` 桶必须保持 Private。Storage RLS 将对象路径第一层目录限制为当前账号 UUID。壁纸不开放给匿名访客，也不因公开主页启用而公开。应用使用短期签名 URL 在已登录设备上显示壁纸。
