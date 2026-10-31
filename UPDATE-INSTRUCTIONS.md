# Alaxee Start v0.5.0 update

This is a batch update based on the already accepted v0.4.0 code.

## Replace these existing files

- `package.json`
- `.github/workflows/ci.yml`
- `src/pages/HomePage.vue`
- `src/pages/WorkspacePage.vue`
- `src/styles/main.css`
- `README.md`
- `CHANGELOG.md`

## Add these new files

- `src/lib/weather-utils.mjs`
- `src/lib/weather-utils.d.mts`
- `tests/layout.test.mjs`
- `tests/weather-utils.test.mjs`

Keep the paths exactly as shown. When using GitHub's web editor, create any missing folders automatically by entering the complete path in **Add file → Create new file**.

## Do not replace

- `package-lock.json`
- `src/lib/layout.ts` (keep the accepted v0.3.1 version)
- `src/App.vue`
- `src/components/CommandPalette.vue`
- Supabase migrations or environment variables

The update does not add an npm dependency and does not require SQL or a Supabase schema change. `package.json` only adds the `test` script, so the existing lockfile remains valid.

## Automated checks

GitHub Actions now runs `npm test` before `npm run build`. Tests use Node 22.16's built-in test runner and cover weather data normalization plus layout profile behaviour. A successful CI run includes both the unit tests and the existing Vue/TypeScript production build.
