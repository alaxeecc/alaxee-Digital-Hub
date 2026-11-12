# ALAXEE Start — Cloudflare Smart vs VPS network monitor

## Product placement

- The user-facing result belongs in ALAXEE Start Home as one compact, code-owned widget.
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
- `GET /group/{name}/weights` for detected Smart groups

It reports sanitized core version, Smart group counts, VLESS node counts, and selector groups that contain both route choices. It does not read profile YAML, subscription URLs or UUIDs; it does not modify runtime config, change proxy selection, restart Clash Party, or download test data. Node labels, hostnames, IP addresses, UUIDs and credential-like strings are not included in the report.

## Next implementation gate

A dual-route comparison is permitted only when the existing selector exposes both the Cloudflare Smart group and a direct VLESS choice whose underlying VLESS leaf nodes are distinct from every VLESS leaf inside Smart. Counting two selector entries is not enough: the same VLESS node may be reachable through both entries.

The owner's Windows diagnostic on 2026-11-13 confirmed one loaded VLESS leaf. The Smart group references that same leaf, and the selector also exposes the VLESS node directly. This is one underlying route with two selection paths, not two independent routes. The topology result must therefore report single-route mode and must not display two speed samples or choose a winner.

The next measurement unit may measure only the currently selected route, without switching any selector. It must use the existing local Mihomo proxy listener and one fixed HTTPS download target, be user-triggered, avoid background traffic, and return a measured Mbps value with a timestamp. It must not claim Cloudflare-vs-VPS comparison. A later dual-route test may be added only after genuinely distinct backend leaves are present and route switching/restoration has been independently validated.

When distinct routes are available, the dual-route test uses one identical target and payload size for each route, sequential sampling, and a finally-path restore of the original selector. It must not run while user downloads are active. No automatic background downloading in the MVP.

## UI and data

- Home shows only Cloudflare Smart vs VPS VLESS, each with last measured Mbps and timestamp, plus a winner when there is a valid same-window comparison.
- Smart's node weight is supplemental diagnostic context, not a speed metric.
- Start can store only a small latest snapshot in the authenticated user's cloud account. Do not store subscription URLs, proxy UUIDs, server addresses, controller secrets, or complete local config. Stale snapshots must be labeled stale.
- No additional cloud resource, paid service, production deployment, or database migration is applied without the owner's explicit approval.

## Safety

- Any future local bridge binds to `127.0.0.1` only.
- Restrict browser origins to exact ALAXEE Start production/Preview origins and local development origins.
- Implement CORS/Private Network Access preflight and fail closed for unknown origins.
- Expose only narrow status/measure routes; never proxy arbitrary user URLs or expose the Mihomo Controller API to the browser.
- Never expose the named-pipe path, full process command line, subscription data, UUIDs, passwords, tokens, or server IPs to the browser or cloud.
- Never automatically change persistent Clash Party profiles, rules, subscriptions, or Smart settings.
- If route discovery is ambiguous, do not measure by switching anything.
