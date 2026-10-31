# Changelog

## 0.1.1 — engineering review and security hardening
- Updated to Vue 3.5, Vite 8, current Supabase JS 2.x, and the maintained `@lucide/vue` package.
- Added Node 22.16 pinning and GitHub Actions build verification.
- Hardened SQL grants: explicit revoke before least-privilege grants; future table/function default privileges tightened.
- Added `auth.uid()` defaults for owner IDs on bookmarks, todos, and notes.
- Tightened public URL checks and slug generation; kept public publishing disabled by default.
- Implemented the password recovery callback route.
- Namespaced guest/account theme and weather preferences; system theme now resolves to OS preference.
- Removed Google Fonts network dependency to improve privacy and reliability in restricted networks.
- Kept legacy Cloudflare Pages, Worker, KV, and D1 untouched.

## 0.1.0 — first modular foundation
- Replaced the single-file concept with Vue 3 + TypeScript + Vite structure.
- Added Supabase client setup through environment variables.
- Added email/password auth and password reset entry point.
- Added private per-account bookmarks, todos, notes, and user settings.
- Added opt-in public page and per-bookmark public/private visibility.
- Added PostgreSQL schema and RLS policies.

### Review fixes in 0.1.1 bundle

- Make the initial SQL migration transactional and use `pg_catalog.btrim` for slug cleanup.
- Remove npm cache configuration from CI until a lockfile exists.
- Make the system theme follow operating-system theme changes.
- Keep password-reset success visible before the user returns to login.

- Route public bookmark reads through a narrowly scoped `SECURITY DEFINER` RPC; do not expose direct anonymous reads from the bookmarks table.
- Tighten anonymous column-level access to public page fields.
- Compact the start page on shorter desktop viewports to prioritize above-the-fold access.
- Pin Lucide Vue to 1.64.0 rather than a just-published point release.
- Added generated Supabase `Database` types so table and RPC names/columns can be checked by TypeScript.
- CI exports the first generated `package-lock.json` as a downloadable artifact; future runs switch to `npm ci`.
- Documented the current limitations of Supabase's built-in Free-plan email sender.
- Generate non-identifying default public slugs instead of deriving them from email addresses.

## 0.1.1 security review follow-up

- Public profile reads now use a constrained RPC, so authenticated users cannot enumerate other users' `public_pages` rows or UUIDs.
- Public bookmark reads remain behind a separate constrained RPC.
- Settings page uses an explicit `window.location.origin` binding rather than relying on an implicit template global.
- Documented that a real npm build must pass in GitHub Actions before production deployment.
