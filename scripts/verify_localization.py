#!/usr/bin/env python3
"""Deterministic CI verification gate for PlainWeather 23-locale internationalization."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALES_DIR = ROOT / "src" / "i18n" / "locales"
DIST_DIR = ROOT / "dist"
POLICY_REVISION = "2026-12-26-v1"

EXPECTED_LOCALES = [
    "en", "es", "es-MX", "pt-BR", "fr", "de", "it", "nl", "ja", "ko",
    "zh-Hans", "zh-Hant", "ru", "uk", "pl", "tr", "ar", "he",
    "hi", "id", "vi", "th", "my",
]
RTL_LOCALES = {"ar", "he"}
PLACEHOLDER_RE = re.compile(r"\{[a-zA-Z0-9_]+\}")
MYANMAR_DIGITS_RE = re.compile(r"[\u1040-\u1049]")
ARABIC_INDIC_DIGITS_RE = re.compile(r"[\u0660-\u0669\u06F0-\u06F9]")


def placeholders(text: str) -> set[str]:
    return set(PLACEHOLDER_RE.findall(text))


def main() -> int:
    failures: list[str] = []
    en_path = LOCALES_DIR / "en.json"
    if not en_path.is_file():
        print("FATAL: missing src/i18n/locales/en.json", file=sys.stderr)
        return 1

    en = json.loads(en_path.read_text(encoding="utf-8"))
    en_keys = set(en.keys())
    if en.get("_policyRevision") != POLICY_REVISION:
        failures.append(f"en.json _policyRevision != {POLICY_REVISION}")

    actual_files = sorted(p.stem for p in LOCALES_DIR.glob("*.json"))
    if sorted(EXPECTED_LOCALES) != actual_files:
        failures.append(f"Locale file set mismatch: expected {sorted(EXPECTED_LOCALES)}, got {actual_files}")

    for loc in EXPECTED_LOCALES:
        p = LOCALES_DIR / f"{loc}.json"
        if not p.is_file():
            failures.append(f"{loc}: missing file")
            continue
        data = json.loads(p.read_text(encoding="utf-8"))
        keys = set(data.keys())
        missing = sorted(en_keys - keys)
        extra = sorted(keys - en_keys)
        if missing:
            failures.append(f"{loc}: missing keys {missing[:5]}")
        if extra:
            failures.append(f"{loc}: extra keys {extra[:5]}")
        if data.get("_policyRevision") != POLICY_REVISION:
            failures.append(f"{loc}: _policyRevision {data.get('_policyRevision')} != {POLICY_REVISION}")

        for k, en_val in en.items():
            if k.startswith("_"):
                continue
            val = data.get(k, "")
            if not isinstance(val, str) or not val.strip():
                failures.append(f"{loc}.{k}: empty value")
                continue
            if placeholders(val) != placeholders(en_val):
                failures.append(f"{loc}.{k}: placeholder mismatch {placeholders(val)} != {placeholders(en_val)}")
            if "←" in val:
                failures.append(f"{loc}.{k}: contains hand-flipped left arrow '←'")
            if loc == "my" and MYANMAR_DIGITS_RE.search(val):
                failures.append(f"my.{k}: contains non-ASCII Myanmar digits (must use 0-9)")
            if loc == "ar" and ARABIC_INDIC_DIGITS_RE.search(val):
                failures.append(f"ar.{k}: contains Eastern Arabic-Indic digits (must use 0-9)")

        # Capability truthfulness checks across every locale
        for cap_key in ("coverageNotice", "footerSources", "privacyP1", "errorOutsideUs", "errorNoPointForecast"):
            txt = data.get(cap_key, "")
            if "api.weather.gov" not in txt and "NWS" not in txt:
                failures.append(f"{loc}.{cap_key}: missing explicit NWS / api.weather.gov attribution")

        if "weather.com/kalshi" not in data.get("kalshiLede", ""):
            failures.append(f"{loc}.kalshiLede: missing weather.com/kalshi settlement source")

        for geo_key in ("footerSources", "privacyP1"):
            txt = data.get(geo_key, "")
            if "Census" in txt or "census.gov" in txt:
                failures.append(f"{loc}.{geo_key}: stale U.S. Census Bureau reference")
            if "Nominatim" not in txt or "Zippopotam" not in txt:
                failures.append(f"{loc}.{geo_key}: missing Nominatim / Zippopotam.us geocoder disclosure")

        if "nws-weather-app.apps.smolkin.org" not in data.get("privacyP1", "") or "nws-weather-app.smolkapps.com" not in data.get("privacyP1", ""):
            failures.append(f"{loc}.privacyP1: missing public host disclosures")

        if "#q=" not in data.get("privacyP3", "") or "?q=" not in data.get("privacyP3", "") or "IP" not in data.get("privacyP3", ""):
            failures.append(f"{loc}.privacyP3: missing IP / #q= / ?q= disclosure")

        # Specific script & regional terminology gates
        if loc == "zh-Hant":
            if "氣象預報" not in data.get("forecastTitle", ""):
                failures.append(f"zh-Hant.forecastTitle must contain '氣象預報' (got {data.get('forecastTitle')!r})")
            if "降雨機率" not in data.get("precipProb", ""):
                failures.append(f"zh-Hant.precipProb must contain '降雨機率' (got {data.get('precipProb')!r})")
            if "體感溫度" not in data.get("feelsLike", ""):
                failures.append(f"zh-Hant.feelsLike must contain '體感溫度' (got {data.get('feelsLike')!r})")
            joined = "\n".join(data.values())
            for banned_prc in ("软件", "数据", "设置", "默认"):
                if banned_prc in joined:
                    failures.append(f"zh-Hant contains Mainland PRC term {banned_prc!r}")

        if loc == "my" and not re.search(r"[\u1000-\u109F]", data.get("headerSubtitle", "")):
            failures.append("my.headerSubtitle lacks Myanmar script")
        if loc == "ar" and not re.search(r"[\u0600-\u06FF]", data.get("headerSubtitle", "")):
            failures.append("ar.headerSubtitle lacks Arabic script")
        if loc == "he" and not re.search(r"[\u0590-\u05FF]", data.get("headerSubtitle", "")):
            failures.append("he.headerSubtitle lacks Hebrew script")

    public_privacy = ROOT / "public" / "privacy.html"
    if public_privacy.is_file():
        pub_raw = public_privacy.read_text(encoding="utf-8")
        if f'data-policy-revision="{POLICY_REVISION}"' not in pub_raw:
            failures.append("public/privacy.html: missing matching data-policy-revision")
        for pkey in ("privacyP1", "privacyP2", "privacyP3", "privacyP4"):
            if en[pkey] not in pub_raw:
                failures.append(f"public/privacy.html: out of sync with en.json.{pkey}")

    if DIST_DIR.is_dir():
        for req in ("sitemap.xml", "llms.txt", "index.json", "index.html", "privacy.html", "404.html"):
            if not (DIST_DIR / req).is_file():
                failures.append(f"dist/{req} missing")
        for loc in EXPECTED_LOCALES:
            idx = DIST_DIR / "index.html" if loc == "en" else DIST_DIR / loc / "index.html"
            prv = DIST_DIR / "privacy.html" if loc == "en" else DIST_DIR / loc / "privacy.html"
            expected_dir = "rtl" if loc in RTL_LOCALES else "ltr"
            for page_path in (idx, prv):
                if not page_path.is_file():
                    failures.append(f"Missing built page {page_path}")
                    continue
                raw = page_path.read_text(encoding="utf-8")
                if f'lang="{loc}"' not in raw or f'dir="{expected_dir}"' not in raw:
                    failures.append(f"{page_path.relative_to(ROOT)}: missing lang={loc} dir={expected_dir}")
                if 'hreflang="x-default"' not in raw or 'hreflang="zh-Hant"' not in raw or 'hreflang="my"' not in raw:
                    failures.append(f"{page_path.relative_to(ROOT)}: incomplete hreflang tags")
            if prv.is_file():
                praw = prv.read_text(encoding="utf-8")
                if f'data-policy-revision="{POLICY_REVISION}"' not in praw:
                    failures.append(f"{prv.relative_to(ROOT)}: missing data-policy-revision")
                if loc != "en" and 'class="governing-note"' not in praw:
                    failures.append(f"{prv.relative_to(ROOT)}: missing Two-Tier Governing-Law banner")

    if failures:
        print("LOCALIZATION VERIFICATION FAILED:", file=sys.stderr)
        for item in failures:
            print(f"  - {item}", file=sys.stderr)
        return 1

    print(f"OK: verified all {len(EXPECTED_LOCALES)} locales ({len(en_keys) - 1} keys each, policy_revision={POLICY_REVISION}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
