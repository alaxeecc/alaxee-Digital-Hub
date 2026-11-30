# Virtual QA

Virtual QA tests the exact pull-request SHA against its immutable Cloudflare Pages Preview. Before Playwright receives login credentials, it independently builds and scans the exact SHA, resolves the matching immutable Pages deployment, and recursively fetches/scans the deployed JavaScript module graph. This separates build correctness from deployed-runtime correctness.

## Exact build and backend gate

1. GitHub Actions checks out the immutable 40-character pull-request head SHA with checkout credentials disabled and verifies `git rev-parse HEAD` against that SHA.
2. The disposable CI build uses the expected Singapore project URL and a generated synthetic `sb_publishable_ci_build_only_...` key. It compiles the application but is never used for Auth or deployed.
3. Vite builds the checked-out SHA with `CF_PAGES=1`, the PR branch identity and `CF_PAGES_COMMIT_SHA` set to the full commit SHA.
4. `scripts/verify-built-supabase-target.mjs` checks the embedded full-SHA marker and recursively scans the emitted JavaScript module graph. The build must contain the exact Singapore Supabase origin and exactly one modern Publishable key. External or escaping module imports fail closed.
5. The workflow resolves the successful Cloudflare Pages Check Run for the same full SHA and extracts its immutable `8-character.alaxee-start.pages.dev` URL. A branch alias or a Preview from another SHA is rejected.
6. `scripts/verify-preview-supabase-target.mjs` re-fetches that immutable Preview HTML and every referenced same-origin JavaScript module, then verifies the full SHA, exact Singapore host, `configured` diagnostic metadata, exactly one modern Publishable key, same-origin imports and redirect behavior.
7. Only after the build and deployed module graph pass do the final Playwright step receive `QA_TEST_EMAIL` and `QA_TEST_PASSWORD`.

The Preview verifier accepts only an immutable HTTPS deployment URL for the `alaxee-start` Pages project. It rejects branch aliases, unrelated hosts, redirects, mismatched SHA markers, unapproved Supabase origins, missing or multiple modern Publishable keys and external JavaScript module imports. The workflow has read-only GitHub permissions, uses no Cloudflare management token, does not deploy a second Pages project, and does not change Cloudflare settings.

## Supabase Preview configuration source of truth

The Cloudflare Pages project's **Preview** environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are the single source of truth for the deployed Preview. Vite reads these values directly; repository source code does not hardcode or override either value.

The Vite HTML diagnostics only report whether the raw Preview URL/key inputs are present and syntactically valid (`configured`, `invalid` or `missing`) and the configured hostname. They do not claim the key belongs to the expected project. The deployed module scanner independently enforces the exact Singapore Supabase hostname and exactly one modern Publishable key; the authenticated sign-in then validates that key operationally.

The local exact-SHA CI build cannot read Cloudflare's Preview environment variables. It uses a generated synthetic Publishable-key-shaped placeholder only for compilation and static module-graph checks. It is never used for Auth and is never deployed. No separate `QA_SUPABASE_PUBLISHABLE_KEY` Actions Variable is required.



## Scope in v1

- Sign in with the dedicated QA account using GitHub Actions secrets.
- Verify that a signed-out visitor is redirected away from private routes.
- Capture Home, Workspace, and Settings at 2560, 1440, 1024, 900, 820, 768, 390, and 320 CSS pixels wide. Additionally test synthetic bookmark collections of 4, 5, 8, 12, and 20 items on Home and Workspace at desktop width, plus 5 and 20 items on mobile. These tests intercept read-only bookmark requests and never mutate the QA account's records.
- Record viewport/document dimensions and fail on page-level horizontal overflow or uncaught page errors. At the three intermediate tablet widths (900, 820, and 768px), also inspect every visible Home, Workspace, and Settings card for internal horizontal overflow.
- Exercise the Home layout editor and Workspace bookmark editor open/close interactions without writing data. Exercise the Workspace overview draft/save/refresh/restore flow, including a mocked Cloudflare Analytics response; no live Cloudflare credentials are required by browser tests. Exercise the Workspace overview editor's visibility, order and width draft controls, then cancel and verify the live overview remains unchanged. Temporarily save a Workspace overview visibility/width change, verify it survives refresh, and restore the QA account's original values in a finally block.
- Exercise the Settings master-detail categories on desktop and mobile, verify that only the selected content panel is exposed, and confirm unsaved profile values survive category switching without submitting a write.
- Save a temporary Home layout density and Settings theme change to the dedicated QA account, verify both survive a full page refresh, and restore the account's original values in a finally block.
- Capture a deterministic visual-candidate gallery for the four visual presets at 1440px / 390px and the three motion levels at 1440px. The gallery is diagnostic only, not an automatically approved screenshot baseline.
- Verify the standard 1240px page frame at 1440px and the 1680px adaptive page frame at 2560px; retain screenshots for both Home and wide Workspace.
- Check that the Settings save action stays content-sized and follows the settings grid in normal document flow; do not compare an off-screen card's document position with a sticky element's viewport position.
- Retain Playwright HTML reports, screenshots, and failure traces as workflow artifacts. Settings also gets a real viewport screenshot plus a full-page document-flow screenshot with sticky positioning temporarily neutralized, so the long capture does not misrepresent the sticky bar as covering an arbitrary section.

## Required GitHub Actions configuration

Keep these repository Actions Secrets:

- `QA_TEST_EMAIL`: email for the dedicated test-only account.
- `QA_TEST_PASSWORD`: password for that account.

The two login secrets are referenced only by the final Playwright step. They are unavailable to dependency installation, build, either module-graph scanner, and Preview startup. The Singapore QA account must already exist; the workflow does not create, delete or modify Auth users. It does not perform database/schema/RLS setup.

## Local run

1. Install dependencies with `npm ci` and Chromium with `npx playwright install chromium`.
2. Set `CF_PAGES=1`, `CF_PAGES_BRANCH` to the Preview branch, `CF_PAGES_COMMIT_SHA` to the full SHA, `VITE_SUPABASE_URL` to the Singapore project URL, and `VITE_SUPABASE_PUBLISHABLE_KEY` to the public key from that Preview environment.
3. Run `npm run build`.
4. Set `EXPECTED_PREVIEW_SHA` and `QA_EXPECTED_SUPABASE_PROJECT_REF=kystcwxlqqzgjbdhdmap`; run `node scripts/verify-built-supabase-target.mjs`.
5. Set `PLAYWRIGHT_BASE_URL` to the immutable Cloudflare Preview URL for the same SHA and run `node scripts/verify-preview-supabase-target.mjs`.
6. Only after both scanners pass, set `QA_TEST_EMAIL` and `QA_TEST_PASSWORD` for the final `npm run qa:e2e` step.

Never use the owner account or paste credentials into source files or logs. The authenticated browser state is written only to the runner's ignored `playwright/.auth/` directory and is not uploaded.

## Screenshot policy

The first captures are diagnostic artifacts, not approved visual baselines. Review them at the same browser/OS/viewport before adding `toHaveScreenshot()` expectations. Baseline updates must be reviewed manually; CI must never rewrite or bless snapshots automatically.

## Known v1 boundaries

- Chromium only; Firefox and WebKit are deferred.
- The test account must already be verified and isolated from real personal data.
- Density fixtures do not write to Supabase. Persistence tests temporarily update only the dedicated QA account's Home layout density, Settings theme and Workspace overview settings, then restore the original values in finally blocks; they do not create or delete bookmarks, todos or notes.
- Cloudflare Pages Preview is the required Virtual QA target. The local build scanner is a separate precondition and does not substitute for scanning the immutable deployed Preview.
