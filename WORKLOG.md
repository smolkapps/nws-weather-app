# Worklog

## 2026-12-25 — Full 23-locale internationalization, capability disclosure & postbuild SEO/AEO

- **Goal:** Ship full 23-locale internationalization (`en`, `es`, `es-MX`, `pt-BR`, `fr`, `de`, `it`, `nl`, `ja`, `ko`, `zh-Hans`, `zh-Hant`, `ru`, `uk`, `pl`, `tr`, `ar`, `he`, `hi`, `id`, `vi`, `th`, `my`) for PlainWeather (`nws-weather-app.apps.smolkin.org`) inside isolated branch `i18n/20261225-global-localization`.
- **Actions & Decisions:**
  - **Layer-1 Capability Truthfulness:** Added explicit, localized geographic scope disclosures across header, footer, search placeholder, 404/outside-US coordinate handling (`/points/` HTTP 404 -> `errorOutsideUs`), privacy pages, `/llms.txt`, and `/index.json` stating that forecast data comes from the U.S. National Weather Service (`api.weather.gov`) and covers the United States and U.S. territories only.
  - **Bilingual-Sandwich Native-Language KV-Cache Preload:** Created `src/i18n/locales/en.json` (133 translatable strings + `_policyRevision: "2026-11-03-v1"`), native-script KV-preload charters (`scripts/kv_preloads_1.py`, `scripts/kv_preloads_2.py`), and `scripts/translate_nebius.py` (`deepseek-ai/DeepSeek-V4.1-Flash-1017` via Nebius Token Factory, 8 workers, `<=34` strings/chunk), followed by a cross-model native-editor audit (enforcing Taiwan `zh-Hant` `氣象預報` / `降雨機率` / `體感溫度` and idiomatic Israeli Hebrew `טמפרטורה מורגשת`).
  - **Client UI, Units, RTL & Tall Scripts:** Added `I18nContext`, accessible SVG-globe 23-locale switcher, and `°F · mph` / `°C · km/h` unit toggle (`HeaderControls.tsx`), localized NWS period names & common weather condition phrases (`weatherText.ts`), converted CSS to logical properties (`*-inline-start/end`, `dir="rtl"` for `ar`/`he`, `.ix` single-source arrow mirroring), isolated temperatures/coordinates/wind speeds/buckets in `dir="ltr"` + `tabular-nums`, set Burmese `my` `line-height: 1.7` (`>= 1.65`), and added WCAG 2.1 AA system light/dark theme tokens.
  - **Post-Build Static Routes, Legal & Finishing Gates:** Added `scripts/postbuild-i18n.mjs` and `scripts/verify_localization.py` (wired into `npm run build` and `.github/workflows/ci.yml`) emitting `/<locale>/index.html`, Two-Tier Governing-Law `/<locale>/privacy.html` locked to `policy_revision=2026-11-03-v1`, 23-locale `hreflang` + `x-default`, `sitemap.xml`, `robots.txt` (AI crawlers allowed), `/llms.txt`, `/index.json`, opaque RGB icons, and a clean 1200×630 `og.png`.
- **Verification:**
  - `npm run build` (`tsc -b && vite build && node scripts/postbuild-i18n.mjs`): `totalMissing=0` across 23 locales.
  - `python3 scripts/verify_localization.py`: `OK: verified all 23 locales (133 keys each, policy_revision=2026-11-03-v1)`.
  - `npm test` (Vitest): `11/11` test files, `80/80` tests passed.
  - `node scripts/test-request-scope.cjs`: `4/4` privacy pageview request-scope checks passed.
  - Headless Chrome CDP smoke checks across `en`, `de`, `zh-Hant`, `ar` (RTL), and `my` (Burmese, `27.2px / 16px = 1.70` line-height) on 1280px desktop and 390px mobile in light & dark themes (`scrollWidth === innerWidth`).
- **Next:** Merge `i18n/20261225-global-localization` with any sibling branch once coordinated on `main`.

## 2026-10-16 — Studio CI migration

Goal: run CI on the local Mac Studio with a simple hosted rollback.
Changed only runner selection; original triggers, job names and test/build steps remain.
Same-repository revisions use the dedicated serial Studio runner; public fork PRs retain free hosted Ubuntu validation.
Set repository variable `STUDIO_CI_UBUNTU_LATEST` to the JSON string `"ubuntu-latest"` to restore hosted execution.
Structural YAML comparison passed. Actual migration run is queued for local validation; final receipts and controller instructions are in `smolkapps/new-app-publisher-agent/tools/studio-ci/`.
Next: inspect the actual CI result; retain existing failures separately from runtime setup failures.
