# PlainWeather (`nws-weather-app`)

PlainWeather is a free, keyless web app for **U.S. National Weather Service (`api.weather.gov`)** forecasts, localized across **23 languages** (including RTL Arabic and Hebrew, Taiwan Traditional Chinese `zh-Hant`, and Burmese `my`). Enter a U.S. city, 5-digit ZIP code, street address, or `lat,lon` pair to see current conditions, a collapsible 12-hour forecast, a 7-day outlook, and severity-sorted weather alerts.

Live at **[nws-weather-app.apps.smolkin.org](https://nws-weather-app.apps.smolkin.org/)**. Built with Vite, React, and TypeScript. No account, no API key, and no backend; website page visits are counted with privacy-scoped Umami analytics.

## Geographic Scope

PlainWeather queries the U.S. National Weather Service (`api.weather.gov`). Forecasts cover the **50 U.S. states, District of Columbia, and NWS-covered U.S. territories** (Puerto Rico, U.S. Virgin Islands, Guam, and the Northern Mariana Islands). Cities outside U.S. jurisdiction and territories without NWS gridpoint point forecasts (such as American Samoa) aren't covered, and PlainWeather explains that directly when you search them.

## Features

- **23 Locales (`/<locale>/` static routes + instant language switcher):** `en`, `es`, `es-MX`, `pt-BR`, `fr`, `de`, `it`, `nl`, `ja`, `ko`, `zh-Hans`, `zh-Hant`, `ru`, `uk`, `pl`, `tr`, `ar`, `he`, `hi`, `id`, `vi`, `th`, `my`.
- **Units (`°F · mph` / `°C · km/h`):** Defaults to `°F · mph` in English and `°C · km/h` in international locales, with a one-tap toggle saved in `localStorage`.
- **Search & Device Location:** Search by U.S. city (`City, ST`), 5-digit ZIP code, street address, or `lat,lon`, or click **Use my location** (rounded to two decimal places, ~1.1 km, before calling NWS). Active searches stay in the `#q=` URL hash fragment so your browser doesn't send them to our static web server.
- **Current Conditions, Hourly & 7-Day Forecast:** Humidity, dew point, feels-like temperature, wind speed/bearing, collapsible 12-hour local-timezone strip, and precipitation probabilities.
- **Active NWS Alerts:** Sorted by severity (`Extreme` -> `Severe` -> `Moderate` -> `Minor`) and onset, showing event end times (`ends` with `expires` fallback) and safety instructions. If the alerts endpoint fails, PlainWeather shows a clear warning instead of quiet empty space.
- **Kalshi Temperature-Market Links:** On seven supported U.S. cities (New York, Chicago, Miami, Austin, Denver, Los Angeles, Philadelphia), shows the next daytime NWS forecast high alongside a link to the corresponding Kalshi daily-high series. Reference only; no live prices, no affiliation, and no financial advice.
- **Sample Fallback:** Falls back automatically to saved sample fixtures on the default view when live requests fail, and offers a manual **View sample data** button from error states.
- **Static SEO & Legal Parity:** Post-build static HTML per locale (`dist/<locale>/index.html` and governing-English `dist/<locale>/privacy.html` locked to `policy_revision`), `hreflang` + `x-default`, `sitemap.xml`, `/llms.txt`, `/index.json`, and build-time asset checks.

## Develop & Verify

```bash
npm install
npm run dev                         # local dev server
npm run lint                        # TypeScript type-check
npm run build                       # tsc + vite build + 23-locale postbuild & asset checks
npm run verify:i18n                 # 23-locale key/placeholder/policy_revision/truthfulness gate
node --test scripts/test-request-scope.cjs  # Umami privacy-scope regression suite
npm test                            # Vitest unit, component, and 23-locale parity tests
```

## Data Sources & Disclaimer

- Weather & alerts: [U.S. National Weather Service / NOAA Web API](https://www.weather.gov/documentation/services-web-api) (public, keyless; United States and NWS-covered U.S. territories).
- Geocoding: built-in coordinates for major quick-pick cities, [Zippopotam.us](https://www.zippopotam.us/) (`api.zippopotam.us`) for 5-digit U.S. ZIP codes, and [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) for city, territory, and street searches.
- Temperature markets: referenced from [Kalshi](https://kalshi.com) (`weather.com/kalshi` settlement source). PlainWeather isn't affiliated with Kalshi, doesn't quote live prices, and isn't financial advice.

## License

MIT — see [LICENSE](./LICENSE).
