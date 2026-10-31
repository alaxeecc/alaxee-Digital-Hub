# Changelog

## 0.1.0 — first modular foundation
- Replaced the single-file concept with Vue 3 + TypeScript + Vite structure.
- Added Supabase client setup through environment variables.
- Added email/password auth and password reset entry point.
- Added private per-account bookmarks, todos, notes, and user settings.
- Added opt-in public page and per-bookmark public/private visibility.
- Added PostgreSQL schema and RLS policies.
- Added Cloudflare Pages SPA fallback and baseline security headers.
- Existing Cloudflare KV, D1, Worker, and production deployment remain untouched.
