# ALAXEE Start — Local Device Performance Profiler

## Goal

Run a repeatable, local Windows capture against ALAXEE Start using the installed Microsoft Edge Stable browser. The owner should launch one command and read one HTML report; no manual screen recording, DevTools session, counter watching, or raw-data interpretation is required.

## Run

From the repository root, after normal dependency installation:

\`\`\`powershell
npm run perf:local
\`\`\`

Requirements:
- Windows 10/11 desktop session.
- Node.js 22.12+ and the repository's installed dependencies.
- Microsoft Edge Stable installed.
- Internet access for the first PresentMon download.
- A one-time Windows elevation approval may be shown for PresentMon's ETW capture.

Set \`ALAXEE_PERF_URL\` to use a different ALAXEE Start deployment. The default target is the project's Pages hostname. The profiler uses a clean temporary Edge profile and does not sign in or write application data. The retained PresentMon CSV is filtered to that isolated Edge process family; unrelated Edge windows are not included in the report.

## What it does

1. Reads Windows version, GPU adapters and driver versions, active monitor bounds and current refresh rates. The capture window is placed on the active display with the highest reported refresh rate.
2. Downloads the official PresentMon 2.6.0 x64 console executable to \`%LOCALAPPDATA%\\ALAXEE\\StartPerformance\\tools\\2.6.0\`, checks the release-published SHA-256, and refuses to run a mismatched file. The binary is not stored in Git.
3. Opens a separate headed Edge Stable window on the selected display with hardware acceleration left enabled.
4. Waits for all five Home widget bodies before capture.
5. Runs four fixed 6.5-second scenarios: Aurora idle, all Home widgets visible, repeated Aurora/WebP wallpaper material transitions, and coordinated pointer/focus interactions across Home cards.
6. Collects PresentMon display/presentation frame rows, Chromium Long Animation Frames and Long Tasks, and CDP task/script/style/layout/heap/node counters.
7. Writes a self-contained \`report.html\`, machine-readable \`metrics.json\`, filtered \`frames.csv\`, and Edge-process-filtered \`presentmon-raw.csv\` under \`%LOCALAPPDATA%\\ALAXEE\\StartPerformance\\reports\`.

The wallpaper transition scenario uses a deterministic local 1920×1080 WebP fixture so repeat runs do not depend on a private user's stored wallpaper or network download. It exercises the same root wallpaper material selectors and visual transition path; it is not a test of private wallpaper storage or authentication.

## Capture validity — no synthetic FPS

PresentMon is launched for \`msedge.exe\`, then its records are restricted to the child-process family of the unique temporary Edge profile and to each scenario's Windows QPC time interval. A scenario is valid only when the CSV includes the required process/time/display columns and at least 10 displayed frames with valid \`MsBetweenDisplayChange\` samples.

If Edge cannot be attributed, the CSV lacks displayed-time evidence, the process requires denied elevation, or the capture yields too few frames, the report says **capture invalid**. It does not substitute \`requestAnimationFrame\`, monitor refresh rate, browser timer cadence, or a guessed FPS value. Exit code 2 means the report was generated but one or more PresentMon scenario captures failed validity checks.

The display-cadence estimate is calculated from the median \`MsBetweenDisplayChange\`; it is not the monitor's advertised refresh rate or a universal smoothness score. No absolute performance thresholds are applied during the first run.

## Metrics and interpretation

- PresentMon: process attribution, displayed frame count, not-displayed rows, display interval p50/p95, displayed time, CPU busy, GPU busy and display latency when available.
- Long Animation Frames: count, total duration, blocking duration, style/layout duration and the five worst records when Edge exposes the API.
- Long Tasks: count, total duration and the five worst entries.
- CDP: per-scenario deltas for task, script, layout, style recalculation, JavaScript heap, DOM node and event-listener counters.

The browser instrumentation and Windows display/presentation trace are separate evidence sources. Do not use browser rAF intervals as physical monitor FPS.

## Trust and privacy

PresentMon comes from the official GameTechDev GitHub release. Pinned version: 2.6.0. Release asset SHA-256: \`b2a706bc6ad475749e3b7e3409263aa1e6906d45bdcf993f6dbc0f660188f1af\`. See [the official release](https://github.com/GameTechDev/PresentMon/releases/tag/v2.6.0) and [console application reference](https://github.com/GameTechDev/PresentMon/blob/v2.6.0/README-ConsoleApplication.md). Its release executable is cached per-user and never committed to the repository.

Capture is local. Reports may contain device, driver, display, Edge-process and timing information; they are written only under the current Windows user's Local AppData folder. Review the report before sharing it.

## Visual-effect protection

\`tests/visual-effects-contract.test.mjs\` asserts the current baseline's Aurora blur/saturation, ambient drift, particle texture density, theme animation names/durations, glass blur and selected micro-interaction motion. This deliberately makes accidental visual downgrades fail the project test suite. Accessibility motion-off and reduced-motion paths remain explicit and are not treated as regressions.

A deliberate design change to these values must update the contract together with a reviewed visual decision. Performance optimization must focus on scheduling, raster/compositing, asset decode, and redundant work rather than quietly deleting visual effects.
