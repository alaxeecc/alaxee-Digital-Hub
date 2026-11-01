# Virtual QA

Virtual QA uses Playwright against the Cloudflare Pages branch preview. It is intentionally separate from the Node.js unit-test suite.

The Vite build injects a public `meta[name="alaxee-build-sha"]` marker from Cloudflare Pages' `CF_PAGES_COMMIT_SHA`. Before launching Chromium, the workflow waits for the branch alias to serve the exact pull-request head commit. A responding but stale preview is not considered ready. This prevents browser screenshots and assertions from accidentally testing a previous deployment.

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

## Required repository secrets

Create these under Settings → Secrets and variables → Actions → Repository secrets:

- QA_TEST_EMAIL: email of a dedicated test-only account.
- QA_TEST_PASSWORD: password of that account.

Do not use the owner account, do not paste credentials into source files, and do not print them in logs. The authenticated browser state is written only to the runner's temporary playwright/.auth/ directory, which is ignored by Git and is not uploaded as an artifact.

## Local run

1. Run npm ci.
2. Run npx playwright install chromium.
3. Set QA_TEST_EMAIL and QA_TEST_PASSWORD in your shell without committing them.
4. Set PLAYWRIGHT_BASE_URL to the Cloudflare branch preview.
5. Run npm run qa:e2e.
6. Run npm run qa:report to open the HTML report.

On Windows PowerShell, set the environment variables with $env:NAME = 'value' before running the scripts.

## Screenshot policy

The first captures are diagnostic artifacts, not approved visual baselines. Review them at the same browser/OS/viewport before adding toHaveScreenshot() expectations. Baseline updates must be reviewed manually; CI must never rewrite or bless snapshots automatically.

## Known v1 boundaries

- Chromium only; Firefox and WebKit are deferred.
- The test account must already be verified and isolated from real personal data.
- Density fixtures do not write to Supabase. Persistence tests temporarily update only the dedicated QA account's Home layout density and Settings theme, then restore the original values in a finally block; they do not create or delete bookmarks, todos or notes.
- The preview URL is the Cloudflare Pages branch alias for docs/v0.4-architecture-foundation; update it if the deployment branch is renamed.
