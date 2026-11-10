# ALAXEE VPS Monitor — Product Requirement Brief

> Version: 0.2  
> Status: Planned — product direction defined; technical discovery and implementation delegated to the local AI agent  
> Product surface: ALAXEE Start → Workspace / Personal Center

## 1. What the owner wants

Add a useful VPS status card to the ALAXEE Start Personal Center. The owner wants to glance at the card and immediately understand whether the VPS and its two proxy nodes are healthy, how much traffic remains, and how well the connection performs.

This is a product requirement, not a prescribed technical design. The local AI coding agent is responsible for investigating the real environment, choosing the appropriate tools and architecture, and completing the implementation.

## 2. What must be visible without opening details

The card's first screen should prioritize:

1. **Remaining traffic** — used amount, remaining amount, total quota and reset date, where the source makes those values available and reliable.
2. **Two node statuses** — show Node 01 and Node 02 separately, including each node's connection state and latency when it can be measured correctly.
3. **Download and upload speed** — show the latest useful measurement in a way that reflects the owner's real usage path as closely as technically possible. Make clear whether it is a recent test or a live transfer rate.
4. **Server resource use** — CPU and memory percentage, displayed simply.

Do not hide these primary metrics behind a detail page. The card itself is the main monitoring experience.

## 3. Optional details

A detail view may provide useful supplementary information such as traffic history, disk usage, uptime, recent speed tests or recent service incidents. These details are secondary and should be included only when they add practical value.

Do not turn the feature into a professional server-administration console. Raw process lists, kernel details, low-level counters and specialist metrics are not product goals.

## 4. Product quality requirements

- **Accurate:** every value must come from a real, identifiable source. Do not use sample or fabricated values as live data.
- **Understandable:** use clear labels, familiar units and concise Chinese descriptions. Explain unusual or unavailable metrics in plain language.
- **Honest about freshness:** indicate when information was last updated; distinguish current values from the most recent test.
- **Honest about uncertainty:** distinguish healthy, warning, offline, unknown, stale and unavailable states. Missing data must not be presented as healthy.
- **Useful at a glance:** keep the primary values visible, visually prioritized and readable on desktop and mobile.
- **Lightweight:** avoid unnecessary server load, continuous bandwidth tests, excessive polling and gratuitous dependencies.
- **Reliable:** loss of monitoring must not interrupt or weaken the existing proxy service.
- **Maintainable:** prefer a solution that is simple to operate and troubleshoot over one that merely looks comprehensive.

## 5. Decision authority for the local AI agent

The owner defines the desired outcome and user-facing requirements. The local AI agent owns technical discovery and implementation decisions.

The agent must independently:

1. Inspect the current ALAXEE Start code, architecture, authentication and deployment boundaries, together with the actual VPS, provider, operating system, proxy setup and available service interfaces.
2. Research current, maintained tools and feasible approaches. Consider reusing an existing suitable solution before writing new monitoring software, but do not assume any particular product or technology is required.
3. Compare realistic options against accuracy, security, resource use, operational complexity, compatibility, maintenance burden and cost.
4. Choose and explain the best-fitting approach based on evidence. Do not ask the owner to choose between technologies or make low-level architecture decisions that the agent can resolve.
5. Implement the feature in coherent, verifiable work units, perform the necessary checks, fix issues and present a working result.
6. Report limitations honestly. If a requested metric cannot be measured reliably, explain why and provide the closest truthful alternative rather than inventing data.

The agent may make ordinary reversible implementation decisions autonomously. It must pause for the owner's approval when a step would introduce a paid or recurring service, materially interrupt the existing proxy service, change production infrastructure, alter firewall or DNS settings, modify production data/schema/RLS/permissions, expose a new public management surface, or perform an irreversible operation. It must not request passwords, private keys or secret tokens in chat.

## 6. Safety and preservation requirements

These are outcome constraints, not an instruction to use a particular architecture or vendor:

- Preserve the existing VPS proxy nodes and their working configuration.
- Do not expose SSH credentials, provider credentials or monitoring secrets in browser code, client storage, source control or user-visible output.
- Do not weaken authentication, account isolation or existing access controls to make the card work.
- Do not open management ports or expose administrative interfaces unless a separately reviewed design and explicit approval establish that it is necessary.
- Do not change the VPS, production services, DNS, firewall, database schema, RLS or paid plans without the approval described above.
- Keep monitoring failures isolated from the proxy service and from unrelated Start functions.

The agent is free to select the appropriate collection, API, storage, monitoring product or integration method after investigation. Any selected approach must satisfy the requirements above.

## 7. Completion criteria

The feature is ready for owner review when:

- The Personal Center contains the VPS card.
- Remaining traffic, both node statuses/latencies, latest download/upload measurements, CPU and memory are visible directly on the card whenever reliable data is available.
- Values are traceable to real data sources and show appropriate update/test times.
- Unknown or unavailable values are clearly identified; no metrics are fabricated.
- The card remains understandable and usable at desktop and mobile sizes.
- Existing proxy service and unrelated Start functionality remain unaffected.
- Relevant tests and deployment checks pass for the exact code revision.
- The agent provides a concise report of the chosen approach, why it was selected, what was implemented, the evidence from verification, and any remaining limitations.

## 8. Explicit non-goals

- A general-purpose VPS control panel.
- SSH terminal, process manager, firewall editor or server administration interface.
- Continuous speed benchmarking.
- Professional telemetry dashboards that the owner does not need.
- Building a custom monitoring stack merely for the sake of owning the implementation.
