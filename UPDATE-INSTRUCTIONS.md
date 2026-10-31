# v1.0.0 更新操作说明

这次增加了视觉主题和自定义壁纸。请按顺序操作。

## 第一步：运行一次 Supabase SQL

1. 打开 Supabase Dashboard。
2. 进入 SQL Editor。
3. 打开本更新包中的 `supabase/migrations/0003_wallpapers_storage.sql`。
4. 完整复制 SQL，粘贴到 SQL Editor，点击 Run。
5. 看到 `Success. No rows returned` 即表示执行成功。

这次脚本只创建私有 `wallpapers` Storage 桶和四条账号所有者策略。不要把桶设置为 Public，也不要去修改 `storage` schema 权限。

## 第二步：更新 GitHub 文件

按压缩包中的目录结构，将文件上传到仓库对应位置。覆盖标为“替换”的文件，其他标为“新增”的文件按路径创建。

### 需要替换

- `src/App.vue`
- `src/pages/HomePage.vue`
- `src/pages/SettingsPage.vue`
- `src/lib/theme.ts`
- `src/lib/backup-utils.mjs`
- `src/styles/main.css`
- `tests/backup-utils.test.mjs`
- `README.md`
- `CHANGELOG.md`
- `RELEASE-NOTES.md`
- `supabase/SECURITY-CHECKLIST.md`
- `UPDATE-INSTRUCTIONS.md`（仓库根目录中的中文更新说明）

### 需要新增

- `src/lib/visual-preferences.mjs`
- `src/lib/visual-preferences.d.mts`
- `src/lib/wallpaper-utils.mjs`
- `src/lib/wallpaper-utils.d.mts`
- `supabase/migrations/0003_wallpapers_storage.sql`
- `tests/visual-preferences.test.mjs`
- `tests/wallpaper-utils.test.mjs`
- `tests/visual-system-ui.test.mjs`

请保留目录结构，不要把文件平铺到仓库根目录。

## 第三步：等待自动部署

提交到 `main` 后，GitHub Actions 会自动运行测试、TypeScript 检查和 Vite 构建。CI 通过后 Cloudflare Pages 会自动部署。

不要修改 `package.json`、`package-lock.json`、`.env` 环境变量或旧的 `0001`、`0002` SQL 文件。

## 部署后只需做一次简单确认

进入「设置 → 外观与体验」，切换一套主题，选择一张普通 JPG/PNG/WebP 壁纸，点击保存；刷新网页，确认主题与壁纸仍然存在。

不需要把公开主页打开，也不需要重新测试之前版本已经通过的全部功能。


## 本地预检记录

当前更新包包含 132 项 Node 自动化测试；相关视觉、壁纸和备份用例均已通过。完整 Vue 生产构建仍以 GitHub Actions 的 CI 结果为准。
