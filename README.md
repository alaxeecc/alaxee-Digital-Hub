# Alaxee Start 0.3.0

A personal browser start page and workspace built with Vue 3, TypeScript, Vite, and Supabase.

## What's new in 0.3.0

The workspace now includes a full shortcut manager:

- Add, edit, and delete shortcuts.
- Set a display name, URL, emoji/icon text, and custom category.
- Choose whether each shortcut may appear on the public profile.
- Search shortcuts and filter by category.
- Reorder shortcuts by drag-and-drop or accessible up/down buttons.
- Shortcut ordering is saved to the existing `bookmarks.sort_order` field; no SQL migration is required.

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

The layout editor is available from the start page through **自定义主页**. Shortcut management is available in **我的工作台**.

- Selecting a preset replaces the current draft with that preset's defaults.
- Widget visibility, order, width and density can then be adjusted.
- Drag-and-drop reordering is supported; up/down buttons provide a keyboard/touch-friendly alternative.
- Press **保存布局** to persist changes. The editor does not write every draft change immediately.
- Logged-in users store the layout in their own `user_settings.layout` row. RLS protects that row.
- Visitors store their layout in local browser storage; it is not synced across devices.

Available widgets: clock/greeting, weather, search, bookmarks, and workspace entry.

## Supabase configuration

In Supabase Authentication → URL Configuration, include the deployed preview domain and `http://localhost:5173/**` in Redirect URLs. Keep email confirmation enabled while testing.

The initial schema is in `supabase/migrations/0001_initial_schema.sql`. Version 0.3.0 uses the existing bookmark columns and policies, so it does not require a new SQL migration. Do not re-run the initial migration against a database that already has the tables.

## GitHub Actions

The CI workflow runs dependency installation and `npm run build` on pushes and pull requests to `main` and `develop`. Keep `package-lock.json` committed and use `npm ci` for reproducible installs.

## Cloudflare Pages preview

- Framework: Vue or Vite
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: `/`
- Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for both Preview and Production builds.

Keep the existing production site and old Cloudflare resources untouched until the preview has passed functional, privacy, and account-isolation tests.

> Note: `package.json` keeps the package metadata version at `0.1.1` to remain compatible with the already committed lockfile from the initial setup. The application feature release is tracked as `0.2.0` in `CHANGELOG.md`. Do not remove or replace the existing `package-lock.json` when applying this update.
