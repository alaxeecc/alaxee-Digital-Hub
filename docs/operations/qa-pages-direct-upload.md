# Isolated Singapore QA Pages deployment

This setup is intentionally separate from the existing Git-integrated alaxee-start Pages project. It must never change that project's settings or Production deployment.

## Target project

Create a new Direct Upload Cloudflare Pages project named alaxee-start-qa:

- Production branch: main.
- Deployment method: Direct Upload (not Git integration).
- No custom domain is required; use the generated pages.dev host.
- Do not add DNS records.
- Do not create or configure any Production Supabase environment.
- The workflow uploads only the static Vite dist directory. It intentionally excludes the repository's functions/ directory and the existing Cloudflare Analytics runtime token.
- Consequently, the QA project does not expose /api/cloudflare/metrics. Cloudflare Workers Analytics is outside this QA target; this Preview validates the application UI and direct browser connections to Singapore Supabase.

The workflow does not create a Pages project. Before upload it reads the named project and fails unless it already exists, is Direct Upload (no Git source), and has production_branch=main. It deploys only to qa-pr-<pull-request-number> and independently checks that Cloudflare reports the deployment as preview for the exact full commit SHA.

## GitHub Actions configuration

Create a GitHub Environment named alaxee-start-qa-pages and configure at least one required reviewer. The Cloudflare Pages deployment token must be an Environment secret, not a repository secret:

- Secret: CLOUDFLARE_QA_PAGES_TOKEN.
- Permission: Cloudflare Pages → Edit (Pages Write) on the ALAXEE Cloudflare account only.
- Do not grant DNS, Zone, Workers, account administration, or billing permissions.
- Do not reuse the Workers Analytics runtime token.

Add the following non-secret environment variable to that GitHub Environment:

- CLOUDFLARE_ACCOUNT_ID: the 32-character Cloudflare Account ID.

Add the following repository Actions variable if it does not already exist:

- QA_SUPABASE_PUBLISHABLE_KEY: Singapore project's browser Publishable Key only. Never use a Supabase Secret/service_role key.

Existing repository secrets QA_TEST_EMAIL and QA_TEST_PASSWORD remain scoped to the final Playwright step, after the deployment API and compiled bundle checks pass.

## Workflow boundaries

1. The build job has no Cloudflare token. It checks out the exact PR head SHA, sets the immutable Vite build marker, builds with the pinned Singapore Supabase URL, and recursively scans the compiled JavaScript module graph.
2. The deployment job runs behind the protected alaxee-start-qa-pages Environment. It checks that the project already exists with production_branch=main, uploads only static assets using a pinned patched Wrangler release, and resolves the immutable deployment URL from Cloudflare's deployment API by exact project, Preview environment, branch and full SHA.
3. The browser job re-fetches that immutable URL, verifies the full SHA marker and Singapore project origin, and only then injects the existing QA login credentials into the Playwright step.

The Wrangler CLI is pinned to 4.158.0. This is newer than the fixed 4.59.1 release for CVE-2026-0933 affecting untrusted --commit-hash interpolation. The workflow also validates the commit SHA before passing it as a separate process argument with shell=false.

No Pages project, token, variable, database, RLS policy, Production setting or DNS record is created or modified by adding this code.
