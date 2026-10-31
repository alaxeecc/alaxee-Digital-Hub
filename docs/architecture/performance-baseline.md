# ALAXEE performance baseline and optimisation plan

> Scope: source-level request-path review and low-risk improvements. This document does not claim a Lighthouse score or measured network timing. Browser measurements are still required.

## What the code did before this checkpoint

### Home after account restoration
- The app shell reads `user_settings` to apply theme, accent and visual preferences.
- The Home page independently read the same settings row for search provider, saved city and layout metadata.
- Home also reads bookmarks, todos and notes in parallel.
- If a saved city exists, Home awaited geocoding and then forecast data before its initialization promise completed.
- Theme and preset application could wait for the private wallpaper signed-URL request.

### Private wallpaper
- Wallpapers remain in a private Supabase Storage bucket with owner-scoped policies.
- The database stores a validated storage reference, not a permanent signed URL.
- The browser requests a time-limited signed URL and then downloads the WebP asset.
- Uploads already set a long cache-control value on the stored object and compress output to WebP with a 2 MB ceiling.

## Improvements in this checkpoint

1. **Shared settings request:** App and Home use one loader. Concurrent/near-concurrent reads for the same account share one request and a short two-second cache window. Cache entries are keyed by user ID, are not shared across accounts, are not retained after errors, and can be invalidated after successful settings writes.
2. **Weather is non-blocking:** saved-city weather refresh starts after the core account settings have populated the page. The user can interact with Home while geocoding/forecast requests complete.
3. **Progressive visual application:** theme and visual preset are applied before waiting for a private wallpaper signed URL. On account switch, the old account's wallpaper is cleared immediately; for the same account, an already-applied wallpaper can remain visible while its refreshed URL is being prepared.
4. **Stable Hero/Weather pair:** the actual widget roots inside WidgetHost share the paired row height. The weather widget keeps detailed metrics and the five-day forecast collapsed by default, so resolving weather does not unexpectedly enlarge its card.
5. **Responsive shortcut grid:** shortcut card columns auto-fill according to a minimum card width, reducing unused horizontal space without tying the layout to a fixed number of shortcuts.

## What has deliberately not changed

- No public bucket or public wallpaper URL.
- No weaker Storage policy or RLS change.
- No database schema changes.
- No new image, animation or WebGL dependency.
- No speculative persistent cache of private signed URLs in localStorage.
- No bypass of auth restoration or route access checks.

## Next profiling steps

Use the actual deployed preview and browser DevTools Network/Performance panels. Record at least:
- navigation TTFB and time to first content;
- duration of `user_settings`, bookmarks, todos and notes requests;
- signed wallpaper URL response duration;
- wallpaper image transfer size, cache status and decode/paint timing;
- Open-Meteo geocoding and forecast durations separately;
- LCP, CLS and long tasks on desktop and mobile;
- a repeat visit with cache enabled versus disabled.

The next likely work items, ranked by evidence:
1. Add small loading skeletons to prevent the logged-in Home from briefly looking like an empty guest page while private records load.
2. Measure the paired Hero/Weather row in the actual browser at desktop, tablet and phone widths; automated source checks cannot prove pixel alignment.
3. Consider a shared initial account bootstrap that passes the already-loaded profile/settings snapshot to pages without extra reads.
4. Review whether the auth bootstrap can mount the app before session restoration without causing protected-route flashes. Do not change it without inspecting route guards.
5. Inspect actual wallpaper transfer size and cache headers before introducing IndexedDB, a public CDN or image transformations.

## Design principle

Optimise perceived speed first: render the visual shell and saved layout promptly, then hydrate private content and secondary weather. Do not trade away private data isolation or add complex caching before measurements justify it.
