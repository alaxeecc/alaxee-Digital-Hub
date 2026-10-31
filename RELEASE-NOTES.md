# Alaxee Start v0.5.0

## Weather

- Current temperature, apparent temperature, humidity and wind.
- Five-day weather outlook with daily high/low.
- Daily precipitation probability, sunrise and sunset.
- Manual refresh and protection against stale overlapping city requests.
- Uses the existing Open-Meteo public forecast endpoint and existing saved city preference.

## Workspace overview

- Bookmark count.
- Pending/completed counts from the latest 30 todos, with completion rate.
- Count of the latest 10 saved notes.

## Engineering workflow

- Added 11 Node built-in unit tests covering weather parsing, weather-code mapping and layout profile/normalization behaviour.
- GitHub Actions runs `npm test` before the existing typecheck and production build.
- No added package, SQL migration, new secret or environment variable.
