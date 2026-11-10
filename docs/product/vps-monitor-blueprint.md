# ALAXEE VPS Monitor — Product and Implementation Blueprint

> Version: 0.1  
> Status: Planned — discovery required; no VPS or Production changes authorized  
> Product surface: ALAXEE Start → Workspace / Personal Center overview

## 1. Product goal

Provide one compact, glanceable VPS status card for the owner's existing server and its two proxy nodes. The card is a practical personal-infrastructure monitor, not a general-purpose server administration panel.

The first screen must answer:

1. How much monthly traffic remains, and when does the quota reset?
2. Are the two nodes reachable, and what is the measured latency for each?
3. What were the latest download and upload speed-test results?
4. Are CPU and memory usage within a normal range?

The card itself must show these primary values. A detail view is optional and secondary; it may contain traffic history, disk usage, uptime, recent tests and incidents. Do not make the owner open a detail page just to see latency or remaining traffic.

## 2. Card information hierarchy

### Always visible on the card

| Priority | Metric | Required presentation |
|---|---|---|
| 1 | Traffic remaining | Remaining / total, usage progress, reset date, data source and freshness |
| 2 | Node 01 and Node 02 | Separate online/unknown/offline state and separate latency in ms |
| 3 | Download and upload | Latest valid user-triggered speed-test result, with test time |
| 4 | CPU and memory | Current percentage and a compact visual indicator |

The card should remain readable at desktop and mobile widths. Use the existing ALAXEE visual system and restrained interaction language; do not add dashboard chrome, dense server terminology or decorative charts to the card.

### Optional detail content

- Daily/monthly traffic history.
- Disk capacity and usage.
- Server uptime and last collector contact.
- Recent speed-test records.
- Recent confirmed outages or warning events.
- Collector and data-source diagnostics written in plain language.

Do not add process lists, kernel details, raw logs, port inventories or other information that does not help the owner make a practical decision.

## 3. Data semantics and source-of-truth rules

### Traffic quota

1. Prefer the VPS provider's official account/API data for plan quota, billed usage and reset date.
2. If no usable provider API exists, inspect the provider's billing rules before deriving any remaining amount from local counters.
3. A local interface counter (for example, vnStat) may be shown as locally measured traffic, but it is not automatically equivalent to provider-billed traffic. Billing direction, ingress/egress rules, IPv4/IPv6 accounting, rounding, included traffic and reset boundaries must be verified.
4. If the total quota or reset date is unknown, show that field as unavailable. Never invent a remaining quota or reset date.
5. Display the source and last-update time; distinguish provider-confirmed values from local estimates.

### Node status and latency

- Keep the two configured nodes separate; do not show only an average.
- Prefer a lightweight client-side probe to a deliberately exposed, read-only health endpoint if the actual node topology supports it.
- A browser HTTP response-time measurement is not ICMP ping. Label the measurement accurately (for example, HTTP response latency).
- A server-side probe from Cloudflare or from the VPS does not represent the owner's device-to-node path. Never label it as the owner's connection latency.
- If a trustworthy client-side measurement cannot be implemented safely, show reachability/status separately and mark latency unavailable rather than fabricating it.
- unknown, stale, and offline are distinct states. A missing or timed-out data source must not automatically be reported as healthy or offline without the defined confirmation policy.

### Download and upload speed

- Speed testing is user-triggered or explicitly requested; do not run high-frequency or silent continuous tests.
- The test must measure the owner's actual browser/network path intended for use, not merely the VPS server's outbound bandwidth.
- Use a controlled endpoint and a bounded test size. Explain the expected data consumption before a test starts.
- Show the latest successful result and its timestamp. Keep it distinct from live interface throughput.
- Do not run a test while another test is active; apply timeout, cancellation and result validation.

### Server resources

- Collect CPU, memory and disk with a lightweight, read-only method on the VPS.
- CPU and memory belong on the first-screen card. Disk can remain in details unless a low-space warning is active.
- Report collection time and collector health. Avoid exposing process names or sensitive host metadata.

## 4. Technical architecture

### Data path

Use an outbound-only collector on the VPS:

1. A lightweight collector reads approved system counters and service-health signals locally.
2. It sends a small, schema-versioned snapshot over outbound HTTPS to an authenticated ingestion endpoint.
3. The server-side endpoint validates the device identity, request signature, timestamp, replay window, payload schema and rate limit.
4. The endpoint stores only the required metrics in owner-scoped storage.
5. Start's authenticated read endpoint checks the signed-in Supabase user and returns a bounded, normalized response for the card.

The browser must never connect directly to SSH, a database, a privileged VPS management endpoint or a monitoring secret. Do not require a new public Prometheus/Beszel administration port. Do not store SSH keys, provider credentials or collector secrets in browser code, local storage, VITE_* variables or repository files.

### Collector choice

Do not select or install a monitoring package before discovery. Evaluate the smallest maintainable option against the actual VPS OS and current proxy deployment. An existing lightweight monitor (for example, Beszel) or a narrowly scoped collector may be used only if it meets the data, resource, security and maintenance requirements.

The collector must not change proxy configuration, restart the proxy service, modify firewall rules or expose a management UI as a side effect.

### Start integration

- Product placement: Workspace / Personal Center overview.
- Implement as a first-party, code-owned feature component/service within the existing Workspace architecture.
- Current Workspace overview summary cards render directly in WorkspacePage.vue. Keep this integration on that page's established render path unless a separate architectural need is proven. Do not migrate all Workspace summary cards into WidgetHost merely to add VPS Monitor.
- Keep VPS collection, API contracts, normalization and display presentation within a focused feature boundary; do not put VPS-specific logic into the generic widget host.
- Reuse the existing authenticated server-side API pattern used by the Cloudflare Pages Functions integration, while keeping VPS credentials separate from Cloudflare Analytics credentials.
- Do not use Cloudflare Workers Analytics request counts as VPS billing or quota data.
- Do not write transient telemetry into user_settings.layout. Layout preferences and monitoring data have different lifecycles.

### Persistence

A small history is useful for traffic and latency trends, but storage must be selected after verifying retention, query volume, privacy and account isolation. Reuse Supabase only if the required table/RLS design is justified and reviewed. Any new schema or RLS work requires a separate migration plan, account-isolation tests, rollback notes and explicit authorization before production changes.

Do not add a new database table merely to store every fast-changing sample. Aggregate or retain only the minimum history that supports the product.

## 5. Delivery sequence and placement in the ALAXEE Start roadmap

VPS Monitor is a practical Workspace integration track. It is not a prerequisite for the visual roadmap (Liquid Motion, particles or module symbiosis), and those visual projects do not need to finish before this feature can begin.

### Phase 0 — Blueprint and read-only discovery (planning stage)

- Confirm whether the two nodes belong to one VPS or separate servers.
- Identify the VPS provider, OS, plan quota, billing direction, quota reset boundary and available official API.
- Identify the proxy service and how each node can be checked without exposing management interfaces.
- Determine whether a safe client-side health endpoint is possible.
- Determine how a browser-based speed test can measure the actual path through the intended proxy and bound its data consumption.
- Record the current firewall, public ports and deployment constraints before proposing any change.

**Exit:** data-source matrix, topology diagram and list of unavailable/uncertain metrics. No package installation, firewall edit, DNS change, service restart, database change or Production change in this phase.

### Phase 1 — Data-source proof

- Compare provider-reported quota with local interface counters.
- Verify reset date, traffic direction and units.
- Prove that Node 01 and Node 02 can be distinguished.
- Prove what latency measurement actually represents.
- Prove the speed test follows the owner's real browser/network path.
- Define resource sample interval, freshness limit and failure semantics.

**Exit:** every first-screen metric has a named source, unit, update interval, freshness policy and explicit unavailable state.

### Phase 2 — Collector and secure ingestion (Preview-first)

- Implement or configure the smallest outbound-only collector.
- Add a signed ingestion API and authenticated read API.
- Add bounded payload validation, replay protection, rate limits, timeouts and owner/device authorization.
- Add storage only after the data contract and retention strategy are approved.
- Keep all testing on non-production infrastructure and Preview.

**Exit:** real metrics arrive in Preview; unauthorized, stale, malformed and replayed requests fail safely; existing proxy traffic continues unaffected.

### Phase 3 — First-screen card

- Add the VPS Monitor card to the Workspace / Personal Center overview.
- Show traffic remaining, both node states/latencies, latest download/upload test results, CPU and memory without opening details.
- Add clear source and freshness labels, loading/unknown/stale/error states and a manual refresh action.
- Keep speed testing explicitly user-triggered and show estimated data consumption before starting.

**Exit:** desktop/mobile card is readable; data values match their underlying sources; no mock values are presented as live data.

### Phase 4 — Optional details and alerts

Only after the first-screen card is reliable, consider traffic history, latency trends, disk usage, uptime, incident history and threshold notifications. Add only details that are demonstrably useful; do not turn the feature into an operations console.

## 6. Acceptance criteria

- The card directly shows monthly traffic remaining, both node states and their separately measured latency, latest download/upload results, CPU and memory.
- Traffic figures state whether they are provider-confirmed or locally measured; quota and reset are never guessed.
- Latency labels identify the measurement path and never confuse server-side probing with the owner's device-to-node path.
- Speed tests are bounded and user-triggered, with expected data consumption disclosed.
- unknown, stale, offline, error and healthy states have distinct meanings.
- No secret is exposed to the browser or committed to the repository.
- Collector communication is outbound-only unless a separately reviewed design proves otherwise.
- No proxy service interruption, firewall/DNS change, production configuration change, database/RLS change or paid service is introduced without the relevant approval.
- Existing Workspace cards, layouts, user preferences and account isolation remain intact.
- CI, typecheck, build, relevant Virtual QA and exact-SHA Preview validation pass before the feature is considered ready. Visual review includes desktop and mobile.

## 7. Explicit non-goals

- A general-purpose hosting control panel.
- SSH terminal, process manager, firewall editor or service installer UI.
- Continuous bandwidth benchmarking.
- Raw system telemetry or specialist metrics that do not support an owner decision.
- A second independent monitoring SaaS dashboard.
- Any assumption that provider traffic accounting equals local interface counters.
