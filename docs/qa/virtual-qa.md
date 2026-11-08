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

## Coverage

- Sign in with the dedicated QA account and verify that signed-out visitors are redirected away from private routes.
- Capture Home, Workspace, and Settings across wide desktop, desktop, tablet and mobile widths.
- Exercise Home and Workspace editors without writing data; test documented persistence flows and restore the QA account's original values in finally blocks.
- Capture diagnostic screenshots, viewport metrics, console errors and failure traces. Screenshots are diagnostic only and are not approved visual baselines.
