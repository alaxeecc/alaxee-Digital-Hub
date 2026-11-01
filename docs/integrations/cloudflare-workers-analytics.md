# Cloudflare Workers analytics card

> Status: preview-only integration; no production Cloudflare settings or secrets are configured by this change.

## What the card reports

The optional Workspace overview card reads the previous 24 hours of Cloudflare Workers GraphQL Analytics:

- requests, errors and subrequests
- CPU time P50 and P99
- source and last-updated timestamp

This is traffic/runtime analytics, **not a billing meter**. Do not derive plan quota or billable usage percentages from these GraphQL counts. Cloudflare documents the `workersInvocationsAdaptive` query and its request, error, subrequest and CPU quantile fields in its [Workers metrics tutorial](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/).

The card is hidden by default. Enable it in Workspace → 自定义概览 → Cloudflare Workers after the preview environment has been configured.

## Pages Function configuration

The read-only endpoint is `GET /api/cloudflare/metrics`. It validates the Supabase access token, verifies that the Supabase user ID matches the configured owner ID, and only then queries Cloudflare. It returns a narrow metrics payload and never returns the Cloudflare token.

Configure these variables in the **Cloudflare Pages Preview environment only** when ready to test this feature. Do not copy values into source files or `VITE_*` variables.

| Variable | Value | Secret? |
|---|---|---|
| `SUPABASE_URL` | Existing Supabase project URL (same value as the frontend Supabase URL, without the `VITE_` prefix) | No |
| `SUPABASE_PUBLISHABLE_KEY` | Existing Supabase publishable key | No |
| `ALAXEE_CLOUDFLARE_OWNER_ID` | The ALAXEE owner's Supabase Auth user UUID | No |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account ID (32-character account tag) | No |
| `CLOUDFLARE_API_TOKEN` | A dedicated Cloudflare API token with **Account → Account Analytics → Read** only | **Yes** |

### Setup sequence

1. In Cloudflare, open the ALAXEE Start Pages project → Settings → Variables and Secrets → Preview.
2. Add the four non-secret variables above. Copy the Supabase URL and publishable key from the existing project environment; get the owner UUID from the correct Supabase Auth user record and the account ID from Cloudflare.
3. Create a dedicated Cloudflare API token with the Account Analytics Read permission only. Add it as `CLOUDFLARE_API_TOKEN` and mark it as a secret.
4. Save the Preview variables and trigger a new preview deployment.
5. Visit the PR preview, sign in as the configured owner, enable Cloudflare Workers in Workspace → 自定义概览, and use 刷新数据.

Do **not** paste the API token into ChatGPT, GitHub source, issue comments, browser storage, or frontend build variables. Do not configure Production variables as part of this preview test.

## Access and failure behavior

- Missing settings: `unknown` / “未配置”
- Missing or invalid login: `401`
- A signed-in user other than the configured owner: `403`
- Missing Cloudflare credentials: `unknown` / “未配置”
- Upstream/auth service errors: a generic error response with no raw provider message

The function is read-only; it cannot edit Workers, routes, DNS, billing or account configuration.

## Validation

- Unit tests mock Supabase and Cloudflare fetch calls and cover owner checks, payload narrowing, and secret non-disclosure.
- Virtual QA intercepts `/api/cloudflare/metrics` with a fixture; it does not require real Cloudflare credentials.
- The Cloudflare card preview is attached to the Virtual QA artifact for visual inspection.
