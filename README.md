# Alaxee Start — Vue + Supabase foundation (v0.1.0)

This is a fresh, modular foundation for Alaxee Start. It does not replace the live site until you deploy it from GitHub.

## Stack

- Vue 3 + TypeScript + Vite
- Vue Router
- Supabase Auth + `@supabase/supabase-js`
- Supabase PostgreSQL with Row Level Security (RLS)
- Cloudflare Pages for static hosting (existing domain can remain `alaxee.cc`)

## Included in this first foundation

- Responsive, glass-inspired start page with clock, search-engine selection, URL detection, general guest shortcuts, and a city-based weather lookup.
- Email/password sign-up, sign-in, sign-out, and password-reset email flow through Supabase Auth.
- Private workspace with per-account bookmarks, todos, and notes.
- Per-user settings for theme, accent, search provider, and weather city.
- Opt-in public profile route `/u/:slug`.
- Per-bookmark public/private switch. Public links are returned only when the owner's public page is enabled.
- SQL schema and RLS policies for account isolation.

This is a foundation, not a finished production product. Email confirmation settings, custom SMTP, abuse controls, automated tests, import/export, and old KV data migration still need to be configured and verified before inviting other people.

## 1. Create local environment file

Copy `.env.example` to `.env.local` and set:

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Use the Supabase Project URL and **Publishable key**. Never put a Supabase Secret key, legacy service-role key, database password, or Cloudflare Worker secret in a `VITE_` variable or browser code.

`.env.local` is ignored by Git. Do not commit it.

## 2. Initialize database schema

In Supabase Dashboard, open the `alaxee-start` project → SQL Editor → New query.

Copy the entire contents of `supabase/migrations/0001_initial_schema.sql` into the editor and run it once.

The migration creates:

- `profiles`
- `user_settings`
- `bookmarks`
- `todos`
- `notes`
- `public_pages`

It enables RLS, creates owner-only policies for private data, and grants anonymous read access only to enabled public pages and bookmarks explicitly marked public.

Do not run this initial migration repeatedly after creating real user data. If it fails, inspect the exact error before retrying.

## 3. Configure Supabase Auth URLs

In Supabase Dashboard → Authentication → URL Configuration:

- Site URL: `https://alaxee.cc`
- Add Redirect URL: `https://alaxee.cc/**`
- For local development, also add `http://localhost:5173/**`

Keep email confirmation enabled initially. The user must verify their email before signing in if Supabase is configured to require confirmation. Configure custom SMTP before relying on email delivery at scale.

## 4. Install and run locally

Requires a recent Node.js LTS release and npm.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`.

Production build:

```bash
npm run build
```

Build output is in `dist/`.

## 5. Deploy with existing Cloudflare Pages Git integration

Keep the existing Cloudflare Pages project and GitHub connection. Change its build settings to:

- Framework preset: Vue (or Vite)
- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: `/` (if this project is at the repository root)

In Cloudflare Pages → Settings → Environment variables, add these variables for **Production** and **Preview** as appropriate:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

These are build-time Vite variables and become part of the browser bundle. The Publishable key is designed to be public; database safety depends on correct RLS. Do not add any Secret key.

Push the project to a new Git branch first and use Cloudflare's Preview Deployment to test it. Do not replace the current production branch until authentication, RLS, and data migration have been verified.

## 6. Data isolation model

- `profiles`, `user_settings`, `todos`, and `notes` are private to `auth.uid() = user_id`.
- `bookmarks` are private by default. A bookmark can be read anonymously only when `is_public = true` and its owner has an enabled public page.
- `public_pages` stores only fields intentionally approved for publication. Its row is not created as publicly enabled by default.
- A database trigger creates the initial profile, settings, and disabled public-page row when a Supabase Auth user is created.

RLS is not a substitute for testing. Before production, create two test accounts and verify that account A cannot select, update, or delete account B's private rows. Also verify an unauthenticated browser can only read enabled public pages and explicitly public bookmarks.

## 7. Existing legacy Cloudflare data

The existing Cloudflare Worker, KV namespace (`alaxee-home`), D1 database (`alaxee-start-v2`), and production site are deliberately untouched by this project scaffold.

Do not delete or modify those resources yet. First get the new project working in a Preview Deployment, then create a deliberate, repeatable export/import process for `dashboard:v1` and selected public fields. The legacy KV should only be retired after the migrated account data is verified in Supabase and a separate backup exists.

## 8. Known next steps

1. Test the initial SQL migration in the Supabase project.
2. Verify Auth email-confirmation and redirect behavior.
3. Run two-account RLS isolation tests.
4. Improve bookmark editing/reordering and persist layout modules.
5. Add explicit public-page preview and field-level privacy controls.
6. Implement a safe legacy KV export/import tool.
7. Add automated tests and a rollback checklist before production cutover.
