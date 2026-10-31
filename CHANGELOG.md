# Changelog

## 0.2.0 — Personalization system

- Added three home layouts: Balanced, Minimal, and Dashboard.
- Added a visual layout editor with widget visibility, drag-and-drop ordering, accessible move-up/move-down controls, widget width choices, and compact/comfortable density.
- Persists signed-in users' layout JSON to `user_settings.layout`; guest preferences are stored locally in the current browser.
- Added backward-compatible normalization for the original v0.1 layout JSON. No database migration is required because `user_settings.layout` already exists.
- Reworked the home page into a responsive 12-column composition with compact, above-the-fold priorities.

## 0.1.1 — Security and project foundation

- Tightened Supabase table grants and row-level security.
- Restricted anonymous public-page reads to explicitly published fields and bookmarks.
- Added GitHub Actions CI and Node.js version pinning.
- Improved theme handling and responsive layout.
