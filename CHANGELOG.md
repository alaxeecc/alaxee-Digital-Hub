# Changelog

## v0.6.0 — Personal workflow and responsive workspace

- Added account-scoped favorite bookmarks and a bounded recent-visit list, stored in the existing `user_settings.layout` JSONB value; no schema migration is required.
- Favorites and recent visits influence homepage shortcut ordering; recent visits are recorded from homepage links, workspace links and the global command palette.
- Added a compact homepage focus area with high-priority/upcoming tasks and pinned notes; both link directly to their workspace records.
- Added task priority and optional due date controls, plus per-task priority editing.
- Added note pin/unpin controls; pinned notes appear in the homepage focus area.
- Added mobile layout adjustments for focus cards and task creation controls.
- Added built-in tests for preferences normalization, persistence compatibility, favorites, recency ordering, stale-reference cleanup, task ranking and due-date labels.
- No SQL migration, new environment variable or npm dependency is required.

## v0.5.0 — Weather and workspace polish

- Expanded the weather card with a five-day outlook, daily high/low, precipitation probability, sunrise/sunset and a manual refresh control.
- Added request sequencing so an older city lookup cannot overwrite a newer result.
- Added a compact workspace overview for bookmarks, recent pending/completed todos and recent notes.
- Added built-in Node.js unit tests for weather response parsing, weather-code mappings and layout-profile behaviour.
- GitHub Actions now runs the automated tests before the TypeScript check and production build.
- No database migration, secret or new npm dependency is required.

## v0.4.0 — Global search and quick actions

- Added an app-wide command palette, available with Ctrl+K / Cmd+K or the top-bar search button.
- Added account-scoped search for personal bookmarks, todos and notes.
- Added quick actions to add bookmarks, todos and notes, and navigate to key areas.
- Added keyboard navigation and contextual focus for workspace records.
- No database migration or new secret is required.

## v0.3.1 — Independent home-layout profiles

- Save the Balanced, Minimal and Dashboard layouts independently.
- Preserve each template's widget visibility, order, width and density.
- Keep compatibility with the earlier single-layout data format.
- Confirm cloud settings updates before reporting a successful save.

## v0.3.0 — Shortcut manager

- Added bookmark create, edit and delete actions.
- Added custom titles, URLs, emoji icons, categories and per-entry public/private settings.
- Added search, category filters and saved ordering.
- Reused the existing Supabase tables and row-level security policies.

## v0.2.0 — Personalization system

- Added Balanced, Minimal and Dashboard home layouts.
- Added widget visibility, drag-and-drop ordering, width choices and compact/comfortable density.
- Persisted signed-in users' layout preferences to `user_settings.layout`; guest preferences use local browser storage.
- Added backward-compatible layout normalization.

## v0.1.1 — Security and project foundation

- Tightened Supabase table grants and row-level security.
- Restricted anonymous public-page reads to explicitly published fields and bookmarks.
- Added GitHub Actions CI and Node.js version pinning.
