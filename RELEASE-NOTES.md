# Alaxee Start v0.6.0

## Favorites and recent bookmarks

- Favorites can be toggled from the private workspace bookmark manager.
- Favorites are prioritized on the homepage.
- Recently visited bookmarks are recorded from homepage links, workspace links and global search results; the newest visits are shown first.
- The history is bounded to the latest eight entries to keep user settings compact.
- Preferences are stored in the existing user settings JSONB field, separately from the three layout profiles.

## Tasks and notes

- The homepage workspace card shows the top three pending tasks, prioritizing high priority and nearer due dates.
- Pinned notes are shown alongside the focus list. Both tasks and notes link directly to their private workspace records.
- New tasks can be given a priority and optional deadline; existing task priority can be changed.
- Notes can be pinned or unpinned from the workspace.

## Responsive refinements

- The homepage focus card and task composer adapt to narrow screens.
- The workspace favorites/recent strip wraps cleanly on mobile.

## Engineering and safety

- Added nine unit tests for bookmark preference normalization, persistence compatibility, favorites, recency ordering, cleanup, task prioritization and date labels.
- The complete suite currently contains 20 Node built-in tests.
- No database migration, new secret, new environment variable or npm dependency is required.
- No public-page data path was changed; favorites, recent history, todos and notes remain in private user settings/tables protected by the existing RLS policies.
