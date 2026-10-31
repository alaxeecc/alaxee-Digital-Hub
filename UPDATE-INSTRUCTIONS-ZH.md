# v0.9.3 更新操作说明

这次不需要执行 SQL，不需要修改 Supabase，不需要更改环境变量，也不要修改 `package.json` 或 `package-lock.json`。

## 一、替换已有文件

1. `src/App.vue`
2. `src/components/CommandPalette.vue`
3. `src/pages/WorkspacePage.vue`
4. `src/pages/SettingsPage.vue`（同时修复 v0.9.2 中缺少头像说明文字及旧备份兼容说明导致的两项测试失败）
5. `src/lib/personal-shortcuts.mjs`
6. `src/lib/personal-shortcuts.d.mts`
7. `tests/personal-shortcuts.test.mjs`

## 二、新增文件

1. `src/components/ResourceLibraryDrawer.vue`
2. `src/components/BookmarkJsonImport.vue`
3. `src/lib/resource-catalog.mjs`
4. `src/lib/resource-catalog.d.mts`
5. `src/lib/bookmark-import-utils.mjs`
6. `src/lib/bookmark-import-utils.d.mts`
7. `tests/resource-catalog.test.mjs`
8. `tests/bookmark-import-utils.test.mjs`
9. `tests/resource-library-ui.test.mjs`

## 三、保留现有文件

不要替换 `src/styles/main.css`（保留 v0.9.2 已通过的时间卡片和工作台布局）、头像 Storage SQL、备份工具、布局模块、`package.json`、`package-lock.json`。

之前在 Supabase SQL Editor 已经执行成功的 `0002_avatars_storage.sql` 不需要再次执行。

## 四、提交后自动检查

GitHub Actions 将运行 `npm test`、TypeScript 检查和 Vite 生产构建。确认 CI 通过后，Cloudflare Pages 会自动部署。

## 五、导入你的私人书签

更新包之外还有一个单独文件 `alaxee-private-bookmarks.json`。不要上传到 GitHub，不要把它放进 `public/` 文件夹，也不要分享给其他用户。

部署后进入「工作台」→「导入私人书签」，选择这个 JSON 文件，检查清单后导入。它包含你的个人服务和项目控制台链接，所有导入项都会设为私人。

公共资源书签库中的 GitHub、Cloudflare、Supabase、Vue、Vite、TypeScript、Open-Meteo 和 ChatGPT 等入口则对所有用户可见；只有用户主动添加时才会进入其个人账户。
