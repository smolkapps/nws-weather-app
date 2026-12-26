#!/usr/bin/env python3
"""Batch-translate PlainWeather UI + legal strings into 22 non-English locales via Nebius Token Factory.

Follows the Bilingual-Sandwich Native-Language KV-Cache Preload contract:
- Endpoint: https://api.tokenfactory.nebius.com/v1/chat/completions
- Model: deepseek-ai/DeepSeek-V4.1-Flash-1017
- Key loaded at runtime from /Users/michael/.config/opencode-models/nebius.key (NEVER printed/logged)
- ThreadPoolExecutor(max_workers=8), <=40 strings per chunk, timeout=90
- Omits `temperature` and omits `response_format`
"""

from __future__ import annotations

import concurrent.futures
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LOCALES_DIR = ROOT / "src" / "i18n" / "locales"
EN_PATH = LOCALES_DIR / "en.json"
KEY_PATH = Path("/Users/michael/.config/opencode-models/nebius.key")
API_URL = "https://api.tokenfactory.nebius.com/v1/chat/completions"
MODEL = "deepseek-ai/DeepSeek-V4.1-Flash-1017"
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
2. Preserve all `{placeholder}` tokens (e.g. `{location}`, `{appName}`, `{query}`, `{office}`, `{grid}`, `{percent}`, `{wind}`, `{count}`, `{time}`, `{areas}`, `{city}`, `{ticker}`, `{station}`, `{temp}`, `{first}`, `{second}`) EXACTLY character-for-character.
3. Keep brand/technical tokens `PlainWeather`, `Kalshi`, `Umami`, `NWS`, `NOAA`, `api.weather.gov`, `weather.gov`, `GitHub`, `Global Privacy Control`, `Do Not Track`, `°F`, `°C`, `mph`, `km/h`, and `404` accurate. Keep Western digits `0-9`.
4. LAYER-1 CAPABILITY TRUTHFULNESS: PlainWeather queries `api.weather.gov` and covers ONLY the United States and U.S. territories. Never claim or imply global city forecast coverage.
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


def call_nebius(api_key: str, locale: str, chunk: dict[str, str]) -> dict[str, str]:
    preload = KV_PRELOADS[locale]
    user_prompt = (
        f"{preload}\n\n"
        f"Target locale BCP-47 code: `{locale}`\n"
        f"Translate every value in this JSON dictionary ({len(chunk)} strings) into natural, idiomatic `{locale}` "
        f"and output ONLY the translated JSON object with identical keys and `{{placeholder}}` tokens:\n\n"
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
                cand = parsed.get(k, "").strip()
                if not cand:
                    continue
                if placeholders(cand) != placeholders(src_val):
                    continue
                # Strip accidental translator-added trailing arrows on CTA
                if "→" not in src_val and "←" not in src_val:
                    cand = cand.replace("→", "").replace("←", "").strip()
                valid[k] = cand
            if len(valid) == len(chunk):
                return valid
            # Partial success: retry only missing keys in next attempt
            missing = {k: chunk[k] for k in chunk if k not in valid}
            if attempt < 3 and missing:
                sub = call_nebius_single_retry(api_key, locale, missing)
                valid.update(sub)
                if len(valid) == len(chunk):
                    return valid
            last_err = f"validated {len(valid)}/{len(chunk)} keys"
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
                    f"CRITICAL: Keep every `{{placeholder}}` token identical to English! Output ONLY valid JSON:\n"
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
        cand = parsed.get(k, "").strip()
        if cand and placeholders(cand) == placeholders(src_val):
            if "→" not in src_val and "←" not in src_val:
                cand = cand.replace("→", "").replace("←", "").strip()
            out[k] = cand
    return out


def main() -> int:
    if not KEY_PATH.is_file():
        print("Error: nebius.key file not found at expected path.", file=sys.stderr)
        return 1
    api_key = KEY_PATH.read_text(encoding="utf-8").strip()
    if not api_key:
        print("Error: nebius.key is empty.", file=sys.stderr)
        return 1

    en_data: dict[str, str] = json.loads(EN_PATH.read_text(encoding="utf-8"))
    policy_rev = en_data["_policyRevision"]
    translatable_keys = [k for k in en_data if not k.startswith("_")]

    only_locales = sys.argv[1:] if len(sys.argv) > 1 else TARGET_LOCALES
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
                if loaded.get("_policyRevision") == policy_rev:
                    for k in translatable_keys:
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
                if done_count % 10 == 0 or done_count == len(tasks):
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
