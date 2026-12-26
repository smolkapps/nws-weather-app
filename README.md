# PlainWeather (`nws-weather-app`)

A clean, fast weather web app built on the **free, keyless U.S. National Weather Service (NWS) API (`api.weather.gov`)**, localized across **23 languages** (including RTL Arabic & Hebrew, Taiwan Traditional Chinese `zh-Hant`, and Burmese `my`). Search any location in the **United States or U.S. territories** and get current conditions, a 12-hour collapsible hourly forecast, a 7-day outlook, and severity-sorted weather alerts — plus contextual references to matching **Kalshi daily high-temperature markets**.

Live at **[nws-weather-app.apps.smolkin.org](https://nws-weather-app.apps.smolkin.org/)**. Built with Vite + React + TypeScript. No API key, no backend; privacy-scoped website page visits counted with Umami.

## Geographic Scope (Layer-1 Capability Truthfulness)

PlainWeather queries the official U.S. National Weather Service (`api.weather.gov`) and the U.S. Census Bureau geocoder. Coverage includes the **50 U.S. states, District of Columbia, and U.S. territories** (Puerto Rico, U.S. Virgin Islands, Guam, American Samoa, Northern Mariana Islands). Non-U.S. cities are not covered, and every localized UI + error message discloses this scope transparently.

## Features

- **23 Locales (`/<locale>/` static routes + instant client switcher):** `en`, `es`, `es-MX`, `pt-BR`, `fr`, `de`, `it`, `nl`, `ja`, `ko`, `zh-Hans`, `zh-Hant`, `ru`, `uk`, `pl`, `tr`, `ar`, `he`, `hi`, `id`, `vi`, `th`, `my`.
- **Units (`°F · mph` / `°C · km/h`):** Defaults to `°F · mph` in `en` and `°C · km/h` in international locales, with a one-tap header toggle persisted locally.
- **RTL & Tall-Script Typography:** Logical CSS (`*-inline-start/end`, `dir="rtl"` for `ar` and `he`), `dir="ltr"` + `tabular-nums` numeric isolation for temperatures, coordinates, wind speeds, and settlement buckets, and `line-height >= 1.65` for Burmese (`my`).
- **Search & Geolocation:** Search by U.S. city (`City, ST`), ZIP code, or raw `lat,lon` — or use one-tap device geolocation.
- **Current Conditions, Hourly & 7-Day Forecast:** Humidity, dew point, feels-like temperature, wind speed/bearing, collapsible 12-hour local-timezone strip, and precipitation probabilities.
- **Active NWS Alerts:** Sorted by severity (`Extreme` → `Severe` → …) and onset, expandable for official safety instructions.
- **Kalshi Temperature-Market Context:** Shows which 2°F settlement bucket today's official NWS forecast high lands in for supported U.S. cities (reference only; no live odds or affiliation).
- **Offline Sample Fallback:** Falls back to committed NWS fixtures with a clear banner when offline.
- **SEO, AEO & Legal Parity:** Post-build static HTML per locale (`dist/<locale>/index.html` and Two-Tier Governing-Law `dist/<locale>/privacy.html` locked to `policy_revision`), `hreflang` + `x-default`, `sitemap.xml`, `/llms.txt`, and `/index.json`.

## Develop & Verify

```bash
npm install
npm run dev          # local dev server
npm run build        # tsc + vite build + 23-locale postbuild generator (dist/)
npm run verify:i18n  # 23-locale key/placeholder/policy_revision/capability verifier
npm test             # vitest unit, component, and 23-locale parity tests
```

## Data Sources & Disclaimer

- Weather: [NWS / NOAA Web API](https://www.weather.gov/documentation/services-web-api) (public, keyless, **United States & U.S. territories only**).
- Geocoding: [U.S. Census Bureau Geocoder](https://geocoding.geo.census.gov/) (public, keyless).
- Temperature markets referenced from [Kalshi](https://kalshi.com). PlainWeather is **not affiliated with Kalshi**, does not quote live prices, and is **not financial advice**.

## License

MIT — see [LICENSE](./LICENSE).
