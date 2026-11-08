# Virtual QA

Virtual QA runs Playwright against a Vite Preview server bound to loopback inside the same GitHub Actions runner. It does not use Cloudflare Pages, public Preview URLs, deployment tokens, Cloudflare Account IDs or a second hosting project.

## Exact build and backend gate

1. GitHub Actions checks out the immutable 40-character pull-request head SHA and confirms git rev-parse HEAD matches it.
2. The workflow reads the Actions variable QA_SUPABASE_PUBLISHABLE_KEY and requires a browser Publishable key (the sb_publishable_ format or a legacy JWT with role=anon). It rejects service_role and Supabase Secret keys.
3. Vite builds with the pinned Singapore URL https://kystcwxlqqzgjbdhdmap.supabase.co and the Publishable key. CF_PAGES_COMMIT_SHA embeds the full PR SHA in the HTML marker.
4. scripts/verify-built-supabase-target.mjs recursively scans the complete emitted JavaScript module graph. It verifies the full SHA marker and requires the exact Singapore Supabase origin; a Sydney or additional Supabase origin fails closed.
5. Vite Preview starts on the runner's loopback address http://127.0.0.1:4173. The workflow confirms it responds and then scripts/verify-preview-supabase-target.mjs re-fetches the served HTML and every local JavaScript module, checking the same SHA, host and same-origin module/redirect constraints.
6. Only after both scans succeed does the final Playwright step receive QA_TEST_EMAIL and QA_TEST_PASSWORD.

The loopback verifier accepts only the exact http://127.0.0.1:4173/ origin when the explicit CI flag is set. It does not accept arbitrary localhost names, other ports, public hosts or redirects.

## Required GitHub Actions configuration

Add a repository Actions Variable:

- QA_SUPABASE_PUBLISHABLE_KEY: the Singapore Supabase project's browser Publishable key. A legacy anon JWT is accepted. Never use a Supabase Secret/service_role key.

Existing repository Actions Secrets:

- QA_TEST_EMAIL: email for a dedicated test-only account.
- QA_TEST_PASSWORD: password for that account.

The two login secrets are referenced only by the final Playwright step. They are not available to dependency installation, Vite build, either scanner, or the Preview server startup. The Publishable key is browser-public by design and becomes part of the built frontend.

The Singapore QA account must already exist in the Singapore project. The tests that persist UI preferences restore the original values in finally blocks. No database/schema/RLS/auth-user setup is performed by this workflow.

## Local run

1. Install project dependencies with npm ci.
2. Install Chromium with npx playwright install chromium.
3. Set VITE_SUPABASE_URL=https://kystcwxlqqzgjbdhdmap.supabase.co and VITE_SUPABASE_PUBLISHABLE_KEY to the Singapore browser Publishable key.
4. Set CF_PAGES_COMMIT_SHA to the full 40-character commit SHA and run npm run build.
5. Verify the emitted bundle with EXPECTED_PREVIEW_SHA=<full SHA> and QA_EXPECTED_SUPABASE_PROJECT_REF=kystcwxlqqzgjbdhdmap node scripts/verify-built-supabase-target.mjs.
6. Start npm run preview -- --host 127.0.0.1 --port 4173 --strictPort.
7. Set PLAYWRIGHT_BASE_URL=http://127.0.0.1:4173, QA_ALLOW_LOCAL_PREVIEW=true, the expected SHA and project ref; run node scripts/verify-preview-supabase-target.mjs.
8. Only after the host/SHA gate passes, set the two dedicated QA login variables and run npm run qa:e2e.

Never use the owner account or paste credentials into source files or logs. The authenticated browser state is written only to the runner's ignored playwright/.auth/ directory and is not uploaded.

## Scope in v1

- Sign in with the dedicated QA account using GitHub Actions secrets.
- Verify that a signed-out visitor is redirected away from private routes.
- Capture Home, Workspace, and Settings at 2560, 1440, 1024, 900, 820, 768, 390, and 320 CSS pixels wide. Additionally test synthetic bookmark collections of 4, 5, 8, 12, and 20 items on Home and Workspace at desktop width, plus 5 and 20 items on mobile. These tests intercept read-only bookmark requests and never mutate the QA account's records.
- Record viewport/document dimensions and fail on page-level horizontal overflow or uncaught page errors. At the three intermediate tablet widths (900, 820, and 768px), also inspect every visible Home, Workspace, and Settings card for internal horizontal overflow.
- Exercise the Home layout editor and Workspace bookmark editor open/close interactions without writing data. Exercise the Workspace overview draft/save/refresh/restore flow, including a mocked Cloudflare Analytics response; no live Cloudflare credentials are required by browser tests. Exercise the Workspace overview editor visibility, order and width draft controls, then cancel and verify the live overview remains unchanged. Temporarily save a Workspace overview visibility/width change, verify it survives refresh, and restore the QA account's original values in a finally block.
- Exercise the Settings master-detail categories on desktop and mobile, verify that only the selected content panel is exposed, and confirm unsaved profile values survive category switching without submitting a write.
- Save a temporary Home layout density and Settings theme change to the dedicated QA account, verify both survive a full page refresh, and restore the account's original values in a finally block.
- Capture a deterministic visual-candidate gallery for the four visual presets at 1440px / 390px and the three motion levels at 1440px. The gallery is diagnostic only, not an automatically approved screenshot baseline.
- Verify the standard 1240px page frame at 1440px and the 1680px adaptive page frame at 2560px; retain screenshots for both Home and wide Workspace.
- Check that the Settings save action stays content-sized and follows the settings grid in normal document flow; do not compare an off-screen card's document position with a sticky element's viewport position.
- Retain Playwright HTML reports, screenshots, and failure traces as workflow artifacts. Settings also gets a real viewport screenshot plus a full-page document-flow screenshot with sticky positioning temporarily neutralized, so the long capture does not misrepresent the sticky bar as covering an arbitrary section.

## Authenticated Home startup baseline

- The `qa-authenticated-home-startup` project reuses the dedicated QA login state generated by `qa-auth-setup`; it does not request another password or persist user content.
- It measures five isolated browser-context first navigations and five same-context reloads at 1440×900 against the runner-local Singapore Preview (`http://127.0.0.1:4173`).
- Every authenticated diagnostic context independently blocks Supabase Auth / REST / Storage API requests unless the host is exactly the Singapore QA project ref. The test fails if the expected host is never observed or an unapproved host is attempted.
- The report records shell/layout/search/account/widget/avatar/wallpaper readiness milestones, paint/layout-shift/long-task metrics and request-category timings for user settings, bookmarks, todos and notes. Output is category- and duration-only: no raw URLs, query strings, headers, credentials, cookies, response bodies or private content.
- A compact `[qa-home-startup-baseline]` aggregate is printed to the Playwright job log because optional report artifact uploads can be blocked by GitHub storage quota. The JSON attachment remains useful when the artifact service is available.
- A fresh browser context is a clean browser storage/cache context, not a physical device cold boot. This runner baseline is for relative request/readiness attribution; it is not a substitute for owner-device PresentMon data.
