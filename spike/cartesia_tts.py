"""
@name cartesia_tts.py
@functionality `python spike/cartesia_tts.py [--lang te]`: speaks five phrase-bank lines per language with the owner's own Cartesia voice, prints first-audio and total milliseconds, and saves each WAV to spike/out/ for listening.
@layer spike (measurement only; no rules, no scheme data)
@see docs/spike-report.md §2, docs/decisions.md D62, D47, edge.md N12
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any, Mapping

from spike_common import LANGS, SPIKE, Opener, SpikeError, load_settings, require, run_npm, table, urllib_opener

# The bytes endpoint and headers the LiveKit Cartesia plugin 1.9.1 uses; the version default is the plugin's own.
CARTESIA_TTS_URL = "https://api.cartesia.ai/tts/bytes"
DEFAULT_VERSION = "2025-04-16"
FIRST_CHUNK = 4096
HEADERS = ["lang", "line", "first audio ms", "total ms", "file", "clear / odd / wrong"]


def speak(text: str, lang: str, voice: str, settings: Mapping[str, str], opener: Opener, clock: Any = time.perf_counter) -> dict[str, Any]:
    body = json.dumps({
        "model_id": settings.get("CARTESIA_MODEL", "").strip() or "sonic-3.6-2026-08-27",
        "transcript": text,
        "voice": {"mode": "id", "id": voice},
        "language": lang,
        "output_format": {"container": "wav", "encoding": "pcm_s16le", "sample_rate": 24000},
    }).encode("utf-8")
    headers = {
        "X-API-Key": require(settings, "CARTESIA_API_KEY"),
        "Cartesia-Version": settings.get("CARTESIA_VERSION", "").strip() or DEFAULT_VERSION,
        "Content-Type": "application/json",
    }
    started = clock()
    try:
        response = opener(CARTESIA_TTS_URL, headers, body, 30.0)
        first = response.read(FIRST_CHUNK)
        first_ms = round((clock() - started) * 1000)
        audio = first + response.read()
    except Exception as failure:  # noqa: BLE001  (any failure becomes one row, never a stack trace)
        code = getattr(failure, "code", None)
        return {"error": f"HTTP {code}" if isinstance(code, int) else type(failure).__name__}
    return {"audio": audio, "first_ms": first_ms, "total_ms": round((clock() - started) * 1000)}


def run(settings: Mapping[str, str], langs: list[str], out_dir: Path, opener: Opener, lines_for: Any = None) -> str:
    rows: list[list[str]] = []
    for lang in langs:
        voice = settings.get(f"CARTESIA_VOICE_{lang.upper()}", "").strip()
        if not voice:
            rows.append([lang, "(no CARTESIA_VOICE_" + lang.upper() + " in spike/.env)", "", "", "", ""])
            continue
        lines = lines_for(lang) if lines_for else run_npm("spike:lines", ["--lang", lang])
        for line in lines:
            result = speak(str(line["text"]), lang, voice, settings, opener)
            if "error" in result:
                rows.append([lang, str(line["key"]), f"(failed: {result['error']})", "", "", ""])
                continue
            path = out_dir / lang / f"{line['key']}.wav"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(result["audio"])
            rows.append([lang, str(line["key"]), str(result["first_ms"]), str(result["total_ms"]), f"spike/out/{lang}/{path.name}", ""])
    return table(HEADERS, rows)


def chosen_langs(argv: list[str]) -> list[str]:
    if "--lang" in argv:
        index = argv.index("--lang") + 1
        if index < len(argv) and argv[index] in LANGS:
            return [argv[index]]
        raise SpikeError("pass --lang te, --lang hi or --lang en (or nothing for all three)")
    return list(LANGS)


def main() -> int:
    try:
        settings = load_settings()
        require(settings, "CARTESIA_API_KEY")
        print(run(settings, chosen_langs(sys.argv[1:]), SPIKE / "out", urllib_opener))
    except SpikeError as problem:
        print(f"spike: {problem}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
