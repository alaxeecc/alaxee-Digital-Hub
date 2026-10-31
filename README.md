# Alaxee Start 0.1.1 — Vue + Supabase foundation

This repository is the new, isolated Alaxee Start application. It does **not** replace the current `alaxee.cc` website until the new preview has passed the checks below.

## Stack

- Vue 3.5 + TypeScript 5.9
- Vite 8 + Vue Router 4
- `@supabase/supabase-js` 2.x
- Supabase Auth + PostgreSQL + Row Level Security
- Cloudflare Pages for static hosting
- GitHub Actions for type-check/build verification

Direct dependencies are pinned in `package.json`. Node.js 22.16 is used in CI and the included `.node-version` / `.nvmrc`.

## 1. Environment variables

Create `.env.local` from `.env.example` for local development:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Only the Supabase Project URL and Publishable Key belong in the browser build. Never use a Supabase Secret key, legacy `service_role` key, database password, or Cloudflare secret in a `VITE_` variable. `.env.local` is ignored by Git.

## 2. Database initialization

In Supabase Dashboard → SQL Editor → New query, run the complete file `supabase/migrations/0001_initial_schema.sql` once in the new, empty project.

The migration creates `profiles`, `user_settings`, `bookmarks`, `todos`, `notes`, and `public_pages`, plus a constrained `get_public_bookmarks(slug)` RPC for anonymous public-page reads. Default public slugs are non-identifying and are not derived from email addresses. It enables RLS, explicitly revokes broad table grants before granting least-privilege operations, and configures per-user row policies. It also installs a signup trigger that creates the user's profile/settings/public-page row with public publishing disabled by default.

If SQL fails, stop and inspect the exact error. Do not repeatedly run modified snippets against a partially-created schema.

The `src/lib/database.types.ts` file mirrors the migration's table and RPC types. Update it (or regenerate types with the Supabase CLI) whenever the database schema changes.

## 3. Configure Supabase Auth

In Supabase Dashboard → Authentication → URL Configuration:

- Site URL: the preview URL while testing (later add `https://alaxee.cc`).
- Redirect URLs: `https://YOUR-PREVIEW.pages.dev/**`, `https://alaxee.cc/**`, and `http://localhost:5173/**`.

Email/password sign-up is supported. Keep email confirmation enabled. Supabase's default email sender is rate-limited and intended for trying the flow; configure custom SMTP before relying on password reset or inviting users at scale.

The app implements the reset-password callback at `/reset-password`. Ensure this URL is on the allowed Redirect URLs list.

## 4. Local development

Requires Node.js 22.16+ and npm 10+.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Check types and create a production bundle with:

```bash
npm run build
```

Build output is in `dist/`.

## 5. GitHub workflow

- Keep this repository private.
- Use `main` as the stable branch.
- Use `develop` for ongoing work and preview deployments.
- GitHub Actions runs `npm install` (or `npm ci` once a lockfile exists) and `npm run build` on pushes and pull requests to `main` and `develop`. The first successful run exports a generated lockfile artifact.
- Do not add `.env.local` or any Supabase Secret key to the repository.

A lockfile should be generated and committed after the first successful dependency install (`npm install` creates `package-lock.json`). It is not included in this source bundle because this authoring environment could not reliably reach `registry.npmjs.org`, so a trustworthy lockfile could not be produced here. On the first successful GitHub Actions run, the workflow uploads the generated lockfile as the `alaxee-package-lock` artifact. Download that artifact and commit `package-lock.json` to this repository; subsequent CI runs use `npm ci`. CI deliberately does not enable npm caching until the lockfile is committed.

## 6. Cloudflare Pages preview deployment

Create a **new** Cloudflare Pages project connected to this GitHub repository. Keep the old Pages project and `alaxee.cc` domain untouched. Connect the private repository by granting Cloudflare GitHub App access only to `Alaxee-start`.

Build settings:

- Framework preset: Vue (or Vite)
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/`
- Production branch: `main`
- Preview branch: `develop`

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in both Preview and Production environments. Values are build-time and the publishable key is public by design; database access must be protected by RLS.

Use the generated `*.pages.dev` preview URL for tests. Do not attach `alaxee.cc` until authentication, RLS, public-page privacy, and legacy data import have all been tested.

## 7. Data isolation and publication

- `profiles`, `user_settings`, `todos`, and `notes` are private to the authenticated user.
- `bookmarks` default to private. Anonymous users can read only bookmarks marked `is_public = true` when the owner's public page is enabled.
- `public_pages` stores only explicitly public profile fields. Public publishing is disabled by default. Anonymous table reads are limited to safe public profile columns; authenticated direct table reads are limited to the owner's own row. A narrowly scoped `SECURITY DEFINER` RPC returns only enabled public profiles, and another returns only explicitly public bookmarks. Both use an empty `search_path`, fully qualified table names, and never return owner UUIDs.
- Insert operations on bookmarks/todos/notes use `user_id DEFAULT auth.uid()`; the server/database derives the owner from the authenticated session instead of trusting a client-supplied user ID.
- Read `supabase/SECURITY-CHECKLIST.md` and complete the two-account and anonymous-access tests before production.

## 8. Existing Cloudflare resources

The old Pages site, Worker, KV namespace `alaxee-home`, D1 database `alaxee-start-v2`, and their data are deliberately untouched. The old KV data will be exported and imported only after the new app has been tested. Do not delete old resources until migration is verified and a separate backup has been stored.

## 9. Known limitations in 0.1.1

- A reliable `package-lock.json` is still required; add it after the first successful dependency install. Dependency versions are pinned in `package.json`, but a lockfile is still needed for full reproducibility. The authoring environment could not reach the npm registry, so `npm run build` has not been completed here. Do not connect the production domain until the GitHub Actions build is green.
- The SQL migration must be run in the new Supabase project and RLS must be tested with two accounts before public deployment.
- Custom SMTP is not configured by this repository.
- Legacy Cloudflare KV migration is not included yet.
- Drag-and-drop widget layout, richer bookmark management, and data export/import remain future iterations.
