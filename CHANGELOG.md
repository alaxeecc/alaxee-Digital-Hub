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

## [0.4.0] - 2026-10-31

### Added
- App-wide command palette, available with Ctrl+K / Cmd+K or the top-bar search button.
- Search personal bookmarks, todos, and notes within the signed-in account.
- Quick actions to add bookmarks, todos, notes, and navigate to key areas.
- Keyboard navigation in search results (Arrow keys, Enter, Escape).
- Context-aware focus when opening the workspace from a quick action.

### Security
- Search uses the existing Supabase client and account-scoped queries; Row Level Security remains the authorization boundary.
- No database migration or new secrets required.

## [0.4.0] - 2026-10-31

### Added
- App-wide command palette, available with Ctrl+K / Cmd+K or the top-bar search button.
- Search personal bookmarks, todos, and notes within the signed-in account.
- Quick actions to add bookmarks, todos, notes, and navigate to key areas.
- Keyboard navigation in search results (Arrow keys, Enter, Escape).
- Clicking a todo or note result navigates to and highlights that record in the workspace.
- Context-aware focus when opening workspace creation actions.

### Security and compatibility
- Search uses the current Supabase user ID and existing RLS policies.
- Search results are cleared and reloaded when the signed-in user changes.
- No database migration, secret, or npm dependency is required.
- The v0.3.1 per-template layout persistence remains unchanged.
