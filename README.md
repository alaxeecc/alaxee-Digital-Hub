# Alaxee Start 0.6.0

A personal browser start page and workspace built with Vue 3, TypeScript, Vite, and Supabase.

## What's new in 0.2.0

The home page now supports a hybrid layout model:

- **Presets:** Balanced, Minimal, and Dashboard.
- **Free editing:** show/hide widgets, reorder by drag-and-drop, move up/down with accessible buttons, choose widget width, and choose compact/comfortable density.
- **Persistence:** authenticated users save their layout in `user_settings.layout` under their own RLS-protected row; guests save a local-only layout in the current browser.
- **Responsive design:** 12-column desktop layout collapses to a single column on smaller screens. The clock, search and shortcuts remain the primary content.

No SQL migration is required for the layout editor. The `user_settings.layout` JSONB column already exists in migration `0001_initial_schema.sql`. The new layout normalizer remains compatible with the original v0.1 JSON format.

## Stack

- Vue 3 + TypeScript
- Vite
- Supabase Auth + PostgreSQL + Row Level Security
- Cloudflare Pages
- GitHub Actions

## Environment variables

Create `.env.local` from `.env.example` for local development:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Only the Project URL and Publishable Key belong in the browser build. Never put a Supabase Secret key, legacy `service_role` key, database password, or Cloudflare secret in a `VITE_` variable. `.env.local` is ignored by Git.

## Local development

Requires Node.js 22.16+ and npm 10+.

```bash
npm ci
npm run dev
```

Check types and create the production bundle:

```bash
npm run build
```

Vite writes the production output to `dist/`.

## Home layout behaviour

The layout editor is available from the start page through **自定义主页**.

- Selecting a preset replaces the current draft with that preset's defaults.
- Widget visibility, order, width and density can then be adjusted.
- Drag-and-drop reordering is supported; up/down buttons provide a keyboard/touch-friendly alternative.
- Press **保存布局** to persist changes. The editor does not write every draft change immediately.
- Logged-in users store the layout in their own `user_settings.layout` row. RLS protects that row.
- Visitors store their layout in local browser storage; it is not synced across devices.

Available widgets: clock/greeting, weather, search, bookmarks, and workspace entry.

## Supabase configuration

In Supabase Authentication → URL Configuration, include the deployed preview domain and `http://localhost:5173/**` in Redirect URLs. Keep email confirmation enabled while testing.

The initial schema is in `supabase/migrations/0001_initial_schema.sql`. Do not re-run it against a database that already has the tables unless you have checked the migration's idempotence and current schema first.

## GitHub Actions

The CI workflow runs dependency installation, `npm test`, and `npm run build` on pushes and pull requests to `main` and `develop`. Keep `package-lock.json` committed and use `npm ci` for reproducible installs.

## Cloudflare Pages preview

- Framework: Vue or Vite
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: `/`
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for both Preview and Production builds.

Keep the existing production site and old Cloudflare resources untouched until the preview has passed functional, privacy, and account-isolation tests.

> Note: `package.json` keeps the package metadata version at `0.1.1` to remain compatible with the already committed lockfile from the initial setup. The application feature release is tracked as `0.2.0` in `CHANGELOG.md`. Do not remove or replace the existing `package-lock.json` when applying this update.


## v0.4.0 全局搜索

在任意非认证页面使用顶部搜索按钮，或按 `Ctrl+K` / `Cmd+K` 打开命令面板。登录用户可搜索自己的快捷入口、待办和笔记，并可快速添加入口、待办和笔记。访客可使用网页搜索及站点导航。快捷操作会定位到工作台中的对应输入区域。该功能复用现有 Supabase 表与 RLS 策略，无需新增数据库迁移。

## v0.4.0 全局搜索与快速操作

在顶部点击「搜索或操作」，或按 `Ctrl+K` / `Cmd+K` 打开全局命令面板。登录用户可搜索自己账户中的快捷入口、待办与笔记；快捷入口可以直接打开，待办和笔记可以定位到工作台中的对应记录。还可以快速添加快捷入口、待办和笔记。该版本不新增依赖或数据库迁移。


## Automated verification

Run `npm test` to execute the built-in Node.js unit tests. Run `npm run build` to run Vue/TypeScript checks and create the production bundle. GitHub Actions runs both steps for pushes and pull requests.


## v0.5.0 weather and workspace

The weather widget displays current conditions plus a five-day outlook, daily high/low, precipitation probability, sunrise/sunset and the last update time. The selected city is saved with the existing user settings (or local browser storage for guests). The workspace also shows a small overview of bookmarks, recent todos and recent notes.

## Automated verification

Run `npm test` for the built-in Node.js unit tests. The suite covers weather-code mapping, weather payload normalization, layout cloning and normalization, template-profile persistence, legacy layout migration, and widget ordering. Run `npm run build` for Vue/TypeScript checks and the production bundle. GitHub Actions runs both automatically. The tests use Node's built-in test runner; no additional npm dependency is needed.


## v0.6.0 personal workflow

- Mark bookmarks as favorites in the workspace. Favorite bookmarks appear first on the home page; recently opened bookmarks follow. Recent visits are recorded from the home page, workspace bookmark list and global command palette.
- The homepage workspace widget shows a short priority-focused list of pending tasks and pinned notes. Selecting an item opens the corresponding record in the private workspace.
- Todos support a priority and optional due date when created, and priority can be changed later. Notes can be pinned or unpinned; pinned notes appear on the homepage.
- Favorite IDs and recent bookmark history are stored in the existing `user_settings.layout` JSONB value alongside the saved layout profiles. The existing RLS-protected user settings row keeps this metadata account-scoped. No SQL migration is required.
- Guest recent-visit history is stored only in that browser's local storage. Favorites, tasks and private notes require sign-in.

## v0.6.0 automated verification

`npm test` now covers layout profiles, weather parsing, bookmark favorites, recent-visit ordering and bounds, malformed preference data, deletion cleanup, focus-task priority ordering, and due-date labels. GitHub Actions runs the tests before the production build. No additional npm package or environment variable was added.
