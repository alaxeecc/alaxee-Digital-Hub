# Alaxee Start v0.6.0 update

This is a batch update based on the accepted v0.5.0 version. Apply all files below in one commit so the UI and preference helpers remain in sync.

## Replace these existing files

- `src/App.vue`
- `src/components/CommandPalette.vue`
- `src/pages/HomePage.vue`
- `src/pages/WorkspacePage.vue`
- `src/styles/main.css`
- `README.md`
- `CHANGELOG.md`

## Add these new files

- `src/lib/workspace-preferences.ts`
- `tests/workspace-preferences.test.mjs`
- `RELEASE-NOTES.md`
- `UPDATE-INSTRUCTIONS.md`

Keep the paths exactly as shown. When using GitHub's web editor, create missing folders automatically by entering the full path in **Add file → Create new file**. Do not upload the archive contents over the repository root as a single folder.

## Do not replace

- `package.json` or `package-lock.json`
- `src/lib/layout.ts`
- `src/lib/database.types.ts`
- Supabase migrations, `.env` files or Cloudflare environment variables

## Database and compatibility

No SQL migration is required. Favorites and recent visits are stored inside the existing `user_settings.layout` JSONB value under a separate `workspace` property. The existing layout-profile properties are preserved. Existing settings without the new property automatically receive empty favorites/history. Todos use the existing `priority` and `due_at` columns; notes use the existing `is_pinned` column.

All new private metadata remains account-scoped through the existing `user_settings` row and Supabase RLS. No public-page query was expanded.

## Automated verification

GitHub Actions already runs `npm test` followed by `npm run build`. This update adds nine Node built-in tests for workspace preferences and leaves the current test runner and dependencies unchanged. A successful CI run verifies all 20 unit tests, Vue/TypeScript checking and the production bundle.

After CI succeeds, Cloudflare Pages will deploy automatically. The only requested human check is a quick visual confirmation that the deployed home and workspace open correctly; the preference rules, ordering, cleanup and task-priority logic are covered by automated tests.
