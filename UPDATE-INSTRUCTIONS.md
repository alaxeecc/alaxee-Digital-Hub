# Alaxee Start v0.9.2 修复说明

本次只处理两个问题：Supabase 头像存储 SQL 权限错误，以及首页时间卡片过高、时间数字末位被裁切。

## 一、先修复 Supabase SQL

此前的迁移脚本把自定义辅助函数创建在 `storage` schema。Supabase 已限制项目在该受管 schema 中创建自定义数据库函数，因此会出现 `permission denied for schema storage`。本版将函数移动到 `public.avatar_owner_has_public_page(uuid)`，Storage 策略仍然引用该函数。

请打开 Supabase Dashboard → SQL Editor，把本压缩包中的 `supabase/migrations/0002_avatars_storage.sql` 全文复制进去并运行。脚本带有事务和幂等处理；运行成功后再部署前端。

如果仍然报错，请把完整错误文本发回，不要尝试删除或重建 `storage` schema。

## 二、替换 GitHub 文件

把以下文件完整替换到仓库相同路径：

- `supabase/migrations/0002_avatars_storage.sql`
- `supabase/SECURITY-CHECKLIST.md`
- `src/styles/main.css`
- `tests/avatar-storage-migration.test.mjs`
- `tests/ui-polish.test.mjs`

不要改动 `package.json`、`package-lock.json`、`src/lib/layout.ts`、头像页面代码或环境变量。

## 三、检查与体验范围

自动测试会检查辅助函数不再创建于 Supabase 管理的 `storage` schema，并检查时间卡片高度与数字右侧留白。GitHub Actions 仍会自动执行 `npm test`、类型检查和生产构建。

本次人工只需在 SQL 运行成功后观察主页：时间卡片是否更紧凑，时间最后一位是否完整显示。头像功能等 CI 和部署通过后，再单独上传保存一次即可。
