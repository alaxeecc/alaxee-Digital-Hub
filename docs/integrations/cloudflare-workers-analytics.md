# Cloudflare Workers analytics card

> Status: The owner confirmed live Workers Analytics data in Preview on 2026-11-01. Production was not included in that verification. The endpoint is read-only and owner-gated; each Pages environment must have its own correct runtime bindings.

## What the card reports

The optional Workspace overview card reads the previous 24 hours of Cloudflare Workers GraphQL Analytics:

- requests, errors and subrequests
- CPU time P50 and P99
- source and last-updated timestamp

This is traffic/runtime analytics, **not a billing meter**. Do not derive plan quota or billable usage percentages from these GraphQL counts. Cloudflare documents the `workersInvocationsAdaptive` query and its request, error, subrequest and CPU quantile fields in its [Workers metrics tutorial](https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/).

The card is hidden by default. Enable it in Workspace → 自定义概览 → Cloudflare Workers.

## Pages Function and authorization

The read-only endpoint is `GET /api/cloudflare/metrics`. It validates the Supabase bearer token, verifies that the authenticated user ID matches `ALAXEE_CLOUDFLARE_OWNER_ID`, and only then queries Cloudflare GraphQL. It returns a bounded metrics payload and never returns the Cloudflare token.

## Preview configuration

The configured Preview bindings are:

| Variable | Type | Purpose |
|---|---|---|
| `VITE_SUPABASE_URL` | Text | Preferred project URL; keeps the Function aligned with the frontend backend |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Text | Preferred public Publishable key used by the frontend |
| `SUPABASE_URL` | Text fallback | Selected only when both VITE bindings are absent |
| `SUPABASE_PUBLISHABLE_KEY` | Text fallback | Selected only together with SUPABASE_URL when both VITE bindings are absent |
| `ALAXEE_CLOUDFLARE_OWNER_ID` | Text | Owner's Supabase Auth user UUID |
| `CLOUDFLARE_ACCOUNT_ID` | Text | Cloudflare account ID (32-character account tag) |
| `CLOUDFLARE_API_TOKEN` | Secret | Dedicated token with **Account → Account Analytics → Read** only |

### Post-migration owner identity and binding checks

Supabase Auth user UUIDs are project-specific. When accounts are recreated in a different Supabase project, update `ALAXEE_CLOUDFLARE_OWNER_ID` in every Pages environment where the card should work to the owner's **current** Auth user UUID. A stale UUID correctly returns HTTP 403; do not remove the owner check or allow all signed-in users.

The Function selects the `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` pair only when both are present. If either member is present but its partner is missing, it fails closed and does not mix in a legacy value. The dedicated `SUPABASE_URL` / `SUPABASE_PUBLISHABLE_KEY` pair is used together only when both VITE values are absent. This branch accepts only `https://kystcwxlqqzgjbdhdmap.supabase.co`; a stale Sydney URL returns `503 supabase_target_mismatch` before any Auth request. The VITE values are public project configuration, not secrets. The Cloudflare Analytics token remains a server-side Secret and is never exposed to the browser.

For the card to return live metrics, the same deployment environment must also contain `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`. `ALAXEE_CLOUDFLARE_OWNER_ID` must be the owner's current Auth UUID in the Singapore project; UUIDs from the previous project are not portable. Check Preview and Production independently: a successful Preview verification does not prove Production bindings are correct.

**Important runtime boundary:** the Vite branch override changes the static frontend bundle at build time. It does not rewrite `context.env` inside this Pages Function. The Function independently validates its runtime URL against the approved Singapore origin and uses one complete runtime pair. If the Preview Function still has old or incomplete runtime bindings, the endpoint returns a generic `503` and never sends the bearer token to Sydney. Correct Preview runtime bindings in Cloudflare are a separate platform operation and are not changed by this code PR.

### Important Cloudflare environment distinction

Cloudflare Pages has separate project configuration objects for Preview and Production. The owner-facing Dashboard in this project showed one **Settings → Variables and Secrets** surface; the deployments list separately labels each deployment as Production or Preview. Do not assume the Dashboard necessarily presents a separate Preview tab inside that Settings screen.

For this project, the Analytics Secret was configured through the Cloudflare Pages project API by targeting only:

`deployment_configs.preview.env_vars`

The configuration helper preserved all existing Preview variables and `fail_open`, added `CLOUDFLARE_API_TOKEN` as `secret_text`, and did not send Production `env_vars`. A read-after-write check confirmed the name and type in Preview. A new Preview deployment was then required before the Pages Function could read it.

If this configuration must be repeated or rotated, use a narrowly scoped, reviewed local helper/script that:
1. reads the existing project configuration first;
2. updates only `deployment_configs.preview.env_vars`;
3. preserves all existing Preview variables and both `fail_open` values;
4. omits Production `env_vars` from the PATCH body;
5. uses a Pages Edit administration token only for that configuration update and a separate Analytics Read token for the runtime Secret;
6. verifies the Preview name/type after the write.

Never paste either token into ChatGPT, GitHub source, issue comments, browser storage, or frontend `VITE_*` variables. Use hidden local input and never print secret values. Do not configure Production while validating Preview.

## Access and failure behavior

- Missing settings: `unknown` / “未配置”
- Missing or invalid login: `401`
- A signed-in user other than the configured owner: `403`
- Missing Cloudflare credentials: `unknown` / “未配置”
- Upstream/auth service errors: a generic error response with no raw provider message

The Function is read-only; it cannot edit Workers, routes, DNS, billing or account configuration.

## Validation

- Unit tests mock Supabase and Cloudflare fetch calls and cover owner checks, payload narrowing, and secret non-disclosure.
- Virtual QA intercepts `/api/cloudflare/metrics` with a fixture; it does not require real Cloudflare credentials.
- Separate live owner verification on 2026-11-01 confirmed that the Preview Workspace card displayed real Cloudflare Workers analytics data.
- Cloudflare GraphQL analytics are traffic/runtime signals and must not be presented as billing/quota values.
