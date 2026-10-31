# Alaxee Start v0.3.0 update

This patch updates shortcut management in the existing Vue + Supabase project.

## Files to replace

Copy these files into the root of the existing `Alaxee-start` repository, preserving the directory structure:

- `src/pages/WorkspacePage.vue`
- `src/styles/main.css`
- `CHANGELOG.md`
- `README.md`

Replace the complete contents of each matching file. Do not replace `package-lock.json`, `package.json`, `.env` files, Supabase keys, or `src/lib/layout.ts`.

## Database

No SQL change or migration is required. The implementation uses the existing `bookmarks` columns: `title`, `url`, `icon`, `category`, `is_public`, and `sort_order`, along with the existing owner-only row-level security policies.

## After commit

1. Commit the four files to the current `main` branch.
2. Check the GitHub Actions `CI` workflow.
3. After CI passes, let Cloudflare Pages deploy the preview.
4. Test create, edit, delete, category filtering, search, public/private visibility, and sorting with both test accounts. Confirm one account cannot see or modify the other account's shortcuts.

The package metadata version remains unchanged to avoid disturbing the already-committed lockfile. The application feature release is tracked as 0.3.0 in `CHANGELOG.md`.
