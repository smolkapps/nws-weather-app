#!/usr/bin/env python3
"""Batch-translate PlainWeather UI + legal strings into 22 non-English locales.

Reads API credentials at runtime from `NEBIUS_API_KEY` or `NEBIUS_KEY_FILE`
(defaulting to `~/.config/opencode-models/nebius.key`; never printed or logged).
Supports `--keys k1,k2,...` to selectively re-translate updated/added keys while
preserving already-verified translations in each locale JSON.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALES_DIR = ROOT / "src" / "i18n" / "locales"
EN_PATH = LOCALES_DIR / "en.json"
DEFAULT_KEY_PATH = Path.home() / ".config" / "opencode-models" / "nebius.key"
API_URL = "https://api.tokenfactory.nebius.com/v1/chat/completions"
MODEL = os.environ.get("TRANSLATION_MODEL", "deepseek-ai/DeepSeek-V4.1-Flash-1017")
CHUNK_SIZE = 34  # strictly <= 40 strings per chunk
MAX_WORKERS = 8
TIMEOUT_SEC = 90

sys.path.insert(0, str(ROOT / "scripts"))
from kv_preloads_1 import KV_PRELOADS_1  # noqa: E402
from kv_preloads_2 import KV_PRELOADS_2  # noqa: E402

KV_PRELOADS: dict[str, str] = {**KV_PRELOADS_1, **KV_PRELOADS_2}
TARGET_LOCALES = [
    "es", "es-MX", "pt-BR", "fr", "de", "it", "nl", "ja", "ko",
    "zh-Hans", "zh-Hant", "ru", "uk", "pl", "tr", "ar", "he",
    "hi", "id", "vi", "th", "my",
]

PLACEHOLDER_RE = re.compile(r"\{[a-zA-Z0-9_]+\}")

LAYER_A_SYSTEM = """You are localizing PlainWeather, a fast web app providing U.S. National Weather Service (api.weather.gov) forecasts.
LAYER A — DETERMINISTIC STRUCTURAL & CAPABILITY INVARIANTS:
1. Return ONLY a single valid JSON object mapping EVERY input key to its translated string in the requested target locale. Do not wrap in commentary; emit raw JSON `{ ... }`.
2. Preserve all `{placeholder}` tokens (e.g. `{location}`, `{appName}`, `{query}`, `{office}`, `{grid}`, `{percent}`, `{wind}`, `{count}`, `{time}`, `{areas}`, `{city}`, `{ticker}`, `{station}`, `{period}`, `{temp}`, `{first}`, `{second}`) EXACTLY character-for-character.
3. Keep brand/technical tokens `PlainWeather`, `Kalshi`, `The Weather Company`, `weather.com/kalshi`, `Umami`, `NWS`, `NOAA`, `api.weather.gov`, `weather.gov`, `OpenStreetMap Nominatim`, `nominatim.openstreetmap.org`, `Zippopotam.us`, `api.zippopotam.us`, `nws-weather-app.apps.smolkin.org`, `nws-weather-app.smolkapps.com`, `#q=...`, `?q=`, `GitHub`, `Global Privacy Control`, `Do Not Track`, `°F`, `°C`, `mph`, `km/h`, and `404` exact and intact. Keep Western digits `0-9` (never Arabic-Indic or Myanmar digits).
4. CAPABILITY TRUTHFULNESS: PlainWeather queries `api.weather.gov` and covers ONLY the United States and NWS-covered U.S. territories (some remote territories such as American Samoa do not have NWS point forecasts). Never claim global coverage and never mention U.S. Census Bureau.
5. Do not insert directional arrows (`→`, `←`) where the source has none."""


def placeholders(text: str) -> set[str]:
    return set(PLACEHOLDER_RE.findall(text))


def extract_json_object(raw: str) -> dict[str, str]:
    cleaned = raw.strip()
    if "</think>" in cleaned:
        cleaned = cleaned.split("</think>", 1)[1].strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("No JSON object found in completion")
    obj = json.loads(cleaned[start : end + 1])
    if not isinstance(obj, dict):
        raise ValueError("Parsed root is not a JSON object")
    return {str(k): str(v).strip() for k, v in obj.items() if isinstance(v, str)}


def validate_candidate(locale: str, key: str, src_val: str, cand: str) -> str | None:
    cand = cand.strip()
    if not cand:
        return None
    if placeholders(cand) != placeholders(src_val):
        return None
    if "→" not in src_val and "←" not in src_val:
        cand = cand.replace("→", "").replace("←", "").strip()
    if locale == "my" and re.search(r"[\u1040-\u1049]", cand):
        return None
    if locale == "ar" and re.search(r"[\u0660-\u0669\u06F0-\u06F9]", cand):
        return None
    if key == "kalshiLede" and "weather.com/kalshi" not in cand:
        return None
    if key in ("footerSources", "privacyP1") and ("Nominatim" not in cand or "Zippopotam" not in cand):
        return None
    if key == "privacyP1" and ("nws-weather-app.apps.smolkin.org" not in cand or "nws-weather-app.smolkapps.com" not in cand):
        return None
    if key == "privacyP3" and ("#q=" not in cand or "?q=" not in cand or "IP" not in cand):
        return None
    if key in ("coverageNotice", "footerSources", "privacyP1", "errorOutsideUs", "errorNoPointForecast"):
        if "api.weather.gov" not in cand and "NWS" not in cand:
            return None
    return cand


def call_nebius(api_key: str, locale: str, chunk: dict[str, str]) -> dict[str, str]:
    preload = KV_PRELOADS[locale]
    user_prompt = (
        f"{preload}\n\n"
        f"Target locale BCP-47 code: `{locale}`\n"
        f"Translate every value in this JSON dictionary ({len(chunk)} strings) into natural, idiomatic `{locale}` "
        f"and output ONLY the translated JSON object with identical keys, `{{placeholder}}` tokens, URLs, hostnames, and Western `0-9` digits:\n\n"
        f"{json.dumps(chunk, ensure_ascii=False, indent=2)}"
    )
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": LAYER_A_SYSTEM},
            {"role": "user", "content": user_prompt},
        ],
    }
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    last_err = "unknown"
    for attempt in range(1, 4):
        req = urllib.request.Request(
            API_URL,
            data=data,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "User-Agent": "plainweather-i18n-batch/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            content = body["choices"][0]["message"]["content"]
            parsed = extract_json_object(content)
            valid: dict[str, str] = {}
            for k, src_val in chunk.items():
                checked = validate_candidate(locale, k, src_val, parsed.get(k, ""))
                if checked is not None:
                    valid[k] = checked
            if len(valid) == len(chunk):
                return valid
            missing = {k: chunk[k] for k in chunk if k not in valid}
            if attempt < 3 and missing:
                sub = call_nebius_single_retry(api_key, locale, missing)
                valid.update(sub)
                if len(valid) == len(chunk):
                    return valid
            last_err = f"validated {len(valid)}/{len(chunk)} keys ({sorted(set(chunk) - set(valid))})"
        except urllib.error.HTTPError as exc:
            last_err = f"HTTP {exc.code}"
        except Exception as exc:  # noqa: BLE001
            last_err = type(exc).__name__
        time.sleep(1.5 * attempt)
    raise RuntimeError(f"Chunk failed for {locale}: {last_err}")


def call_nebius_single_retry(api_key: str, locale: str, subchunk: dict[str, str]) -> dict[str, str]:
    preload = KV_PRELOADS[locale]
    payload = {
        "model": MODEL,
        "messages": [
            {"role": "system", "content": LAYER_A_SYSTEM},
            {
                "role": "user",
                "content": (
                    f"{preload}\n\nTarget locale: `{locale}`.\n"
                    f"CRITICAL: Keep every `{{placeholder}}`, exact domain/URL (`api.weather.gov`, `weather.com/kalshi`, "
                    f"`Nominatim`, `Zippopotam.us`, `nws-weather-app.apps.smolkin.org`, `nws-weather-app.smolkapps.com`, `#q=...`, `?q=`), "
                    f"and Western `0-9` digits intact! Output ONLY valid JSON:\n"
                    f"{json.dumps(subchunk, ensure_ascii=False, indent=2)}"
                ),
            },
        ],
    }
    req = urllib.request.Request(
        API_URL,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "plainweather-i18n-batch/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
        body = json.loads(resp.read().decode("utf-8"))
    parsed = extract_json_object(body["choices"][0]["message"]["content"])
    out: dict[str, str] = {}
    for k, src_val in subchunk.items():
        checked = validate_candidate(locale, k, src_val, parsed.get(k, ""))
        if checked is not None:
            out[k] = checked
    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--keys", help="Comma-separated list of keys to force-retranslate while preserving all other existing keys.")
    parser.add_argument("locales", nargs="*", help="Optional subset of target locales.")
    args = parser.parse_args()

    api_key = os.environ.get("NEBIUS_API_KEY", "").strip()
    if not api_key:
        key_path = Path(os.environ.get("NEBIUS_KEY_FILE", str(DEFAULT_KEY_PATH))).expanduser()
        if not key_path.is_file():
            print("Error: set NEBIUS_API_KEY or NEBIUS_KEY_FILE.", file=sys.stderr)
            return 1
        api_key = key_path.read_text(encoding="utf-8").strip()
    if not api_key:
        print("Error: API key is empty.", file=sys.stderr)
        return 1

    en_data: dict[str, str] = json.loads(EN_PATH.read_text(encoding="utf-8"))
    policy_rev = en_data["_policyRevision"]
    translatable_keys = [k for k in en_data if not k.startswith("_")]
    force_keys = {k.strip() for k in (args.keys or "").split(",") if k.strip()}

    only_locales = args.locales if args.locales else TARGET_LOCALES
    tasks: list[tuple[str, int, dict[str, str]]] = []
    existing_by_locale: dict[str, dict[str, str]] = {}

    for loc in only_locales:
        if loc not in KV_PRELOADS:
            raise ValueError(f"Missing KV preload for {loc}")
        out_path = LOCALES_DIR / f"{loc}.json"
        existing: dict[str, str] = {}
        if out_path.is_file():
            try:
                loaded = json.loads(out_path.read_text(encoding="utf-8"))
                reuse_existing = bool(force_keys) or loaded.get("_policyRevision") == policy_rev
                if reuse_existing:
                    for k in translatable_keys:
                        if k in force_keys:
                            continue
                        val = loaded.get(k, "")
                        if isinstance(val, str) and val.strip() and placeholders(val) == placeholders(en_data[k]):
                            existing[k] = val
            except Exception:  # noqa: BLE001
                existing = {}
        existing_by_locale[loc] = existing
        missing_keys = [k for k in translatable_keys if k not in existing]
        for idx in range(0, len(missing_keys), CHUNK_SIZE):
            slice_keys = missing_keys[idx : idx + CHUNK_SIZE]
            tasks.append((loc, idx // CHUNK_SIZE, {k: en_data[k] for k in slice_keys}))

    print(f"Queued {len(tasks)} chunks across {len(only_locales)} locales (max_workers={MAX_WORKERS}, chunk<={CHUNK_SIZE}).")
    t0 = time.time()
    errors: list[str] = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        future_map = {
            pool.submit(call_nebius, api_key, loc, chunk): (loc, cidx)
            for loc, cidx, chunk in tasks
        }
        done_count = 0
        for fut in concurrent.futures.as_completed(future_map):
            loc, cidx = future_map[fut]
            done_count += 1
            try:
                res = fut.result()
                existing_by_locale[loc].update(res)
                if done_count % 5 == 0 or done_count == len(tasks):
                    print(f"  [{done_count}/{len(tasks)}] completed ({loc}#chunk{cidx}) in {time.time() - t0:.1f}s")
            except Exception as exc:  # noqa: BLE001
                errors.append(f"{loc}#chunk{cidx}: {exc}")

    for loc in only_locales:
        ordered: dict[str, str] = {"_policyRevision": policy_rev}
        missing_for_loc = 0
        for k in translatable_keys:
            if k in existing_by_locale[loc]:
                ordered[k] = existing_by_locale[loc][k]
            else:
                missing_for_loc += 1
        if len(ordered) > 1:
            (LOCALES_DIR / f"{loc}.json").write_text(
                json.dumps(ordered, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
        if missing_for_loc > 0:
            errors.append(f"{loc}: still missing {missing_for_loc} keys")

    if errors:
        print("Translation completed with gaps:", "\n".join(errors), file=sys.stderr)
        return 2
    print(f"All {len(only_locales)} target locales translated and verified in {time.time() - t0:.1f}s.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
