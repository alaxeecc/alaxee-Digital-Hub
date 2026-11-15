# ALAXEE Start — Cloudflare vs VPS network monitor

## Product placement

- The user-facing result belongs in ALAXEE Start Home as a full-width, code-owned comparison panel. Show the fastest-route recommendation first; put the Cloudflare and VPS comparison cards directly below it. Within each route card, show download Mbps before HTTPS TTFB.
- The Windows measurement bridge belongs inside this repository under `scripts/network-monitor/`; it is a companion component, not a new standalone product or another proxy client.
- Alaxee Proxy remains a browser proxy-control extension. The VPS MCP remains a read-only SSH diagnostics tool. Neither should become the primary measurement engine.

## Measurement boundary

The measurement must execute on the owner's Windows computer. A cloud Worker/VPS cannot reproduce the owner's ISP-to-proxy path. Cloud services can store the latest sanitized result and serve it to Start, but they must not present remote measurements as local measurements.

## Clash Party v2.0.4 integration

The exact v2.0.4 source uses a Windows named-pipe IPC connection for its Mihomo API. `getMihomoIpcPath()` creates a pipe under `\\.\pipe\MihomoParty\mihomo-{admin|user}-{session}-{pid}`; the core is started with `-ext-ctl-pipe <path>`. The app's Smart weights method calls `GET /group/{groupName}/weights`, whose declared return type is `Record<string, number>` (proxy name to weight). These weights are not Mbps and must never be displayed as download speed.

References:
- https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/src/main/core/manager.ts
- https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/src/main/core/mihomoApi.ts
- https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/scripts/prepare.mjs

## First implementation unit — read-only local topology discovery

Run on the Windows machine with Node.js 22.12+:

```powershell
node scripts/network-monitor/diagnose.mjs
```

The diagnostic locates the running `mihomo-smart.exe` / Mihomo process, extracts its local named-pipe path from the process command line, and performs only:

- `GET /version`
- `GET /proxies`
- `GET /providers/proxies` for the complete loaded provider inventory (including nodes not currently selected)
- `GET /group/{name}/weights` for detected Smart groups

It reports sanitized core version, current-runtime provider counts, terminal-node counts, group-entry counts, node-type totals, Smart membership, VLESS topology and selector readiness. It also inspects the Portable profile index and locally cached profile YAML for structural counts only. Profile URLs, credentials, server addresses, UUIDs, raw proxy names and raw profile contents are never emitted. It does not fetch subscription URLs, decrypt Age-encrypted profiles, modify runtime config, change proxy selection, restart Clash Party or download test data.

## Next implementation gate

The first required runtime proof is the complete provider inventory. The /proxies endpoint is only the active proxy/group view and must not be treated as a complete subscription inventory. The /providers/proxies endpoint lists loaded providers and their provider-owned proxy arrays, including nodes that are not currently selected. Smart membership is correlated against terminal proxy leaves and parsed weight entries, not nested Smart/Selector group records. Where the active proxy object exposes Mihomo's `provider-name`, it is authoritative; name-only fallback is accepted only when exactly one loaded provider owns that name. Duplicate-name ownership without `provider-name` is reported as ambiguous, never assigned to the first provider. The report separates total provider records from terminal node counts and records only the weight response shape/field names (never node names or raw values).

A runtime provider can be linked to a Smart group only when ownership evidence is unambiguous. That link alone does not establish that the group is Cloudflare EdgeTunnel or that a separate VPS profile is absent. Provider/profile names, node labels, URLs, hosts, IPs and subscription metadata remain local-only.

## Real-time behavior contract

- Current recommendation and route latency use fresh local measurements. The local Agent owns the 10-second measurement cadence; the browser may poll while the tab is in the background. A hidden tab must not actively stop the Sidecar. A sample older than 30 seconds is not eligible for a recommendation and must display as stale/unknown. HTTPS TTFB is measured from a fresh connection; it includes connection setup and the wait for the first response byte, so it represents cold-request web responsiveness rather than ICMP Ping. The Agent also reports `time_pretransfer` as connection setup and the remaining pre-first-byte wait separately.
- Download Mbps is an active measurement, not a passive API statistic. It must never be fabricated from Smart weights, VPS NIC traffic or aggregate Mihomo traffic. Every 15 minutes after a successful paired sample, issue four concurrent, non-overlapping HTTP Range requests per route against one approved OVH US endpoint. The preferred target is the Portland/Hillsboro endpoint; if a complete Cloudflare/VPS pair cannot be measured there, retry the entire pair against the approved Virginia endpoint so both routes are always compared against the same host. Each stream starts at 256 KiB, adapts up to 2 MiB per stream based on the previous aggregate route result, and on any timeout steps down through 128 KiB to a 64 KiB floor. The four streams use distinct byte ranges of one cache-busted URL. Calculate aggregate throughput from total response-body bytes divided by the shared first-body-byte-to-last-body-byte interval; exclude DNS/TCP/TLS/TTFB setup. Baseline/small samples have a 12-second curl limit and larger adaptive samples 20 seconds. A failed paired cycle is retried after 30 seconds, then 60/120/240 seconds, capped at five minutes; a busy or unconfirmed-activity pause is retried after 60 seconds. Only a complete pair on one endpoint is retained; a successful pair returns to the 15-minute interval. Pause tests while local traffic exceeds 512 KiB/s or counters are unavailable. Keep the last three complete successful Cloudflare/VPS pairs in memory, expire them after 20 minutes, and never recommend from unpaired or expired data. This endpoint-specific four-stream comparison does not claim a universal speed for every website.not a passive API statistic. It must never be fabricated from Smart weights, VPS NIC traffic or aggregate Mihomo traffic. Every 15 minutes, issue four concurrent, non-overlapping HTTP Range requests per route against the same fixed OVH US-West object. Each stream uses an adaptive 1–2 MiB chunk based on the previous aggregate route result, for 4–8 MiB total per route (8–16 MiB per paired round; up to about 1.5 GiB/day at uninterrupted 24-hour operation or 512 MiB/day across 8 hours of active monitoring). The four streams use separate byte ranges of one cache-busted URL. Calculate aggregate throughput as the total response-body bytes divided by the wall-clock interval from the first stream's first body byte to the last stream's final body byte; do not add four independently rounded Mbps values and do not include each stream's DNS/TCP/TLS/TTFB setup. A chunk timeout retries once with the 1 MiB per-stream floor. Pause a pair when local traffic exceeds 512 KiB/s or activity cannot be confirmed. Keep the last three complete successful Cloudflare/VPS pairs in memory and calculate both route medians from those same rounds. Keep the last successful paired result visible for up to 20 minutes; expired or unpaired samples cannot produce a recommendation. This four-stream method is closer to mainstream browser speed tests, which use up to four concurrent download connections and adaptively request additional data, but still measures throughput to the fixed OVH endpoint rather than claiming a universal speed to every website.
- Do not continuously download test data every second. Speed-test cadence and payload must balance freshness with bandwidth use and pause while user traffic is active.
- The original inventory stage was read-only. Live measurements are isolated in the Windows companion bridge described below; provider refresh, mass health-check triggers and selector changes remain prohibited.
- Recommendation prioritizes paired download throughput: a route needs at least a 10% download advantage to win on throughput. If download speeds are within 10%, HTTPS TTFB may break the tie; if both comparisons are close, show no clear winner. If download and latency disagree, keep the download-speed winner but state the latency tradeoff. Missing, stale or unpaired data shows "正在检测" or "暂无实时数据", never a cached winner.

Paired downloads use the same fixed URL and byte range through both local proxy ports. They run only after a local network-activity preflight passes; no persistent Profile or selector state is modified.

## UI and data

- Home compares Cloudflare vs VPS VLESS, each with last measured Mbps and timestamp, plus a winner when there is a valid same-window comparison. The Cloudflare label is the user-facing route name; the local Mihomo Smart selection group remains an internal routing detail.
- Smart's node weight is supplemental diagnostic context, not a speed metric.
- Start can store only a small latest snapshot in the authenticated user's cloud account. Do not store subscription URLs, proxy UUIDs, server addresses, controller secrets, or complete local config. Stale snapshots must be labeled stale.
- No additional cloud resource, paid service, production deployment, or database migration is applied without the owner's explicit approval.

## Safety

- Any future local bridge binds to `127.0.0.1` only.
- Restrict browser origins to exact ALAXEE Start production/Preview origins and local development origins.
- Implement exact-origin CORS and the browser Local Network Access permission gate; do not add deprecated PNA preflight headers. Fail closed for unknown origins.
- Expose only narrow status/measure routes; never proxy arbitrary user URLs or expose the Mihomo Controller API to the browser.
- Never expose the named-pipe path, full process command line, subscription data, UUIDs, passwords, tokens, or server IPs to the browser or cloud.
- Never automatically change persistent Clash Party profiles, rules, subscriptions, or Smart settings.
- If route discovery is ambiguous, do not measure by switching anything.

### IPC discovery on Windows

- First use the Mihomo process command line when Windows exposes it through CIM.
- If CIM omits `CommandLine`, correlate the running Mihomo process with its parent Clash Party executable and matching Start Menu shortcut, then inspect only that installation's Portable `data\\logs` (plus known portable log subfolders) for the `Using IPC path:` entry.
- The extracted named pipe is used only inside the local diagnostic to call read-only Mihomo endpoints. It is never included in the report, cloud payloads or logs.
- The diagnostic does not perform a broad disk search. If the parent executable or its matching shortcut cannot be resolved, discovery fails closed and asks for manual investigation rather than selecting an unrelated pipe.


### Local provider ID mapping (optional, on the owner's Windows terminal only)

The default diagnostic JSON intentionally omits provider names. To help the owner map anonymous IDs to their configured subscription names, run:

```powershell
node scripts/network-monitor/diagnose.mjs --show-local-provider-map
```

This optional flag prints `ALAXEE_LOCAL_PROVIDER_MAP` and `ALAXEE_LOCAL_PROFILE_INVENTORY` separately to the local terminal (stderr). The profile inventory shows sanitized saved-profile labels, current-profile match, profile type, URL/key presence booleans and allowlisted structural counts. It never prints profile IDs, raw node names, subscription URLs, hosts, IPs, credentials or source values. The normal `ALAXEE_NETWORK_ROUTE_DIAGNOSTIC` JSON contains only aggregate profile counts. `hasSubscriptionUserInfo=false` means usage metadata was not exposed by the runtime API; it does not mean there is no subscription.


## Saved profiles vs the active Mihomo runtime

The runtime API and the saved profile inventory are different scopes:

- `GET /proxies` and `GET /providers/proxies` describe the one profile currently generated and loaded into the running Mihomo core. They cannot enumerate other profiles saved in Clash Party.
- Clash Party v2.0.4 Portable stores its profile index in `<app-folder>\\data\\profile.yaml` and profile content in `<app-folder>\\data\\profiles\\<id>.yaml`. The profile index has a `current` value; the core is generated from that selected profile. See the version-pinned [Clash Party Portable path implementation](https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/src/main/utils/dirs.ts), [profile loader](https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/src/main/config/profile.ts), and [runtime profile generator](https://github.com/mihomo-party-org/clash-party/blob/v2.0.4/src/main/core/factory.ts).
- The read-only diagnostic therefore inspects the exact Portable data folder derived from the running core's parent executable and the `PORTABLE` marker. It reads only indexed profile files, does not scan the disk, fetch subscription URLs, change the current profile, restart the core or decrypt Age-encrypted profile files.
- The profile index's profile names and local structural summaries are printed only to the local terminal. URLs, profile IDs, credentials, server addresses, node names and raw profile contents are not emitted. Encrypted profiles are marked `age_encrypted` and are not decrypted. The bounded structural parser counts allowlisted top-level `type` fields in both block-mapping entries and single-line YAML Flow Map entries (for example, `- { name: ..., type: vless }`); it is not a general-purpose YAML parser and does not inspect nested arbitrary values. For proxy groups it additionally returns anonymous group indices, allowlisted group-type labels, counts of explicit proxy/provider references, include-all/filter flags, and a local-only correlation of proxy references against cached proxy and group names. Output classifies references as cached node, cross-group link (using only synthetic group IDs), reserved built-in, ambiguous, or unresolved; it also correlates routing-rule targets with groups and marks MATCH/FINAL default targets. Rule targets and raw names are discarded before returning the summary. Group names, proxy names, provider names, filter expressions and all source values remain local and are never emitted.

A profile's saved YAML can establish the existence of cached `proxies`, `proxy-providers` definitions, and Smart/selector groups even when that profile is not selected. A provider definition alone does not mean that its remote node list is currently fetched or available for live measurement. Inactive profiles must not be activated or refreshed just to make the inventory look complete.

## Interpretation guardrails

- `vehicleType=Compatible` is a Mihomo runtime adapter type. It does **not** prove that the source was not a subscription: a downloaded subscription may be materialized as a local YAML profile and then loaded as a compatible provider.
- Missing `subscriptionInfo` means the runtime API did not expose subscription-usage metadata (commonly parsed from the `subscription-userinfo` response header). It does **not** mean that the profile has no subscription URL or is not a subscription.
- Smart-group labels in the diagnostic are neutral synthetic labels (`Smart Group N`). A Smart group type or name does not prove that its provider is Cloudflare EdgeTunnel. Cloudflare/VPS identity must come from the separately inventoried saved-profile name/source plus structural/runtime evidence.
- One VLESS node in the active runtime is not enough to conclude that the owner has only one configured route. It describes only the selected runtime profile.


## Live local measurement companion

The current Home implementation adds a full-width, result-first route comparison panel below the Home toolbar and uses a Windows-local companion process. Measurements remain local; no metric is uploaded to Supabase or Cloudflare.

- Install hidden per-user Windows logon startup once with `pwsh -File scripts/network-monitor/start-agent.ps1 -InstallAutostart`. This registers a standard-user Task Scheduler entry for the current Windows account and starts the loopback-only Agent immediately; it does not require administrator privileges and launches PowerShell hidden. Remove the startup entry with `pwsh -File scripts/network-monitor/start-agent.ps1 -UninstallAutostart`. Start or stop the Agent manually with `pwsh -File scripts/network-monitor/start-agent.ps1` and `pwsh -File scripts/network-monitor/stop-agent.ps1`. The launcher uses Node.js 22.12+ and stores only its PID/log files under `%LOCALAPPDATA%\\ALAXEE\\NetworkMonitor`.
- The companion binds only to `127.0.0.1:17439`. It accepts exact ALAXEE Start production/branch-preview and local-development origins, validates the Host header, and exposes fixed status/start/stop/shutdown operations. It never exposes the Mihomo Controller API or accepts arbitrary URLs.
- The first browser Local Network Access grant must be performed from a user gesture. After that grant is saved, Home automatically connects when it mounts and retries if the local Agent is still starting. Public web pages must be served over HTTPS. Current Chrome-based browsers use the Local Network Access permission gate and standard CORS; deprecated PNA headers are not used.
- The companion starts the already validated EdgeTunnel sidecar only while Home sends a heartbeat. The sidecar has a temporary loopback-only Controller with a random in-memory secret; only the companion reads it. It injects fixed DOMAIN rules for the HTTPS host and both approved OVH download targets, uses the unchanged saved config SHA-256, and stops only the Core process it started. The original Smart Core is revalidated on each measurement cycle through the exact named-pipe IPC endpoint and version captured at startup; it does not treat a Windows `EPERM` process-query result as proof that the Core exited. If that IPC identity stops responding or changes, the current Clash Party Profile is not `Alaxee VPS`, the saved Sidecar fingerprint does not match, a port is occupied, or required resources are missing, monitoring fails closed.
- HTTPS TTFB is sampled every 10 seconds through VPS port 7890 and EdgeTunnel Smart port 17890. Each sample is a fresh HTTPS process. The public metric is cold-connection `time_starttransfer`; the Agent also reports `time_pretransfer` (connection setup) and `time_starttransfer - time_pretransfer` (wait from request transfer start until the first response byte). These are web-response timings, not ICMP Ping. Every EdgeTunnel sample is accepted only when the temporary Smart DOMAIN rule hit counter increases.
- Download throughput is sampled every 15 minutes using four parallel HTTP Range streams per route. The preferred endpoint is the OVH Portland/Hillsboro server; if a complete Cloudflare/VPS pair cannot be measured there, the entire pair is retried against the approved OVH Virginia endpoint. Both routes in a pair always use the same host. Each stream starts at 256 KiB, adapts up to 2 MiB based on the previous route result, and on any timeout steps down through 128 KiB to a 64 KiB floor. Requests are bounded to 12 seconds for baseline/small chunks and 20 seconds for larger adaptive chunks. Throughput uses body bytes divided by `time_total - time_starttransfer`, not whole-request time. Non-timeout errors are not retried with smaller chunks, and samples from different endpoints are never combined into one comparison pair. Before each pair, Windows network-interface byte counters are sampled for 3 seconds. The pair is skipped if traffic exceeds 512 KiB/s or the counters are unavailable. The monitor does not generate continuous downloads.
- Latency samples expire after 30 seconds; download samples expire after 20 minutes. The latency card shows total HTTPS TTFB plus its connection-setup and post-request first-byte-wait components. When the network is busy, a still-fresh previous sample remains visible with its age, but no new download is started. Recommendations require paired route downloads sampled within two minutes of each other.
- The browser polls the local companion while the Home tab remains open, including when the tab is hidden. Hiding the tab does not release the Sidecar. Leaving/unmounting Home sends an explicit stop; if the browser crashes or stops heartbeats, the Agent uses a 180-second idle timeout as a cleanup fallback. Hidden-tab timer throttling is therefore tolerated without keeping an orphaned Sidecar indefinitely. Metrics remain only in the companion's process memory and are discarded when it exits. No user profile, node label, IP, UUID, credential, Controller secret or raw config is sent to the browser or cloud.

The current companion targets the verified local Sidecar config SHA-256 `5e7cd1fbc675e7d48bf8b34b82df48ed02ca9447372d5fea3cc59c95c1a4f6de` and the `Alaxee VPS` current main Profile. Rebuild/requalify the sidecar before changing either profile or runtime asset. The one-shot baseline (EdgeTunnel Smart: 1190.13 ms / 35.50 Mbps; VPS VLESS: 1509.58 ms / 2.38 Mbps) is historical context only and is not hard-coded into Home.


### Physical network traffic telemetry

- The local Agent samples only active physical adapters using Windows `Get-NetAdapter -Physical` and `Get-NetAdapterStatistics`.
- Windows `ReceivedBytes` deltas are exposed as local download rate; `SentBytes` deltas are exposed as local upload rate. Rates refresh every five seconds while the monitoring session is active.
- Adapter interface indexes are used only as ephemeral in-process keys to pair consecutive snapshots. Names, MACs, addresses and per-adapter records are never returned from the local Agent API.
- If the physical adapter set changes, a counter resets, the cmdlets are unavailable, or sampling fails, the directional rates return to unknown until two consistent snapshots are available. The implementation never substitutes the previous aggregate rate or virtual/TUN adapter counters.
- The download-test busy preflight uses the sum of the same physical RX/TX rates. It remains read-only and does not inspect or change proxy, TUN, DNS or route configuration.


### Legacy agent port isolation

- The current Agent protocol binds to `127.0.0.1:17439`. Port `17438` is retained only as an isolated legacy slot for the previously published `source-e2deb275` daemon.
- That legacy source references `startSidecar()` and `stopSidecar()` but does not define either function. Its session-stop and shutdown handlers therefore cannot complete; do not repeatedly call them or force-terminate the process.
- The current launcher preserves the old PID under a version-specific legacy PID file and starts the corrected Agent on port `17439`. The Home client uses only the current port.


### Download throughput calibration and interpretation

- The previous implementation used one 1–2 MiB HTTP Range request per route. That short, single-TCP-flow sample is not comparable to multi-connection browser speed tests and can materially understate a high-bandwidth path before the flow has ramped up.
- The current implementation uses four concurrent Range streams, each on a distinct byte interval of the same OVH test object. It reports aggregate Mbps from the shared wall-clock body-transfer window.
- The UI's unit is **Mbps (megabits per second)**, not MB/s. Divide Mbps by 8 for approximate decimal MB/s (for example, 547 Mbps ≈ 68.4 MB/s).
- Even after calibration, results are endpoint-specific. Different browser speed-test servers, protocols and thread scheduling can legitimately return different numbers; use this monitor for a repeatable Cloudflare-vs-VPS comparison to the same US-West test endpoint, not as an exact substitute for every website's speed test.
