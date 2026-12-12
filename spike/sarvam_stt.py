"""
@name sarvam_stt.py
@functionality `python spike/sarvam_stt.py`: sends each spike recording to Sarvam speech-to-text and prints, per sentence, the transcript, whether a confidence came back, the language code, the latency and what Bharosa's own rules hear in it.
@layer spike (measurement only; no rules, no scheme data)
@see docs/spike-report.md §1, docs/decisions.md D62, D47, D58 (6)
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any, Mapping, Optional

from spike_common import SPIKE, Opener, SpikeError, load_settings, multipart, require, run_npm, table, urllib_opener

# The REST endpoint, header and form fields the LiveKit Sarvam plugin 1.9.1 uses (plugins/sarvam/stt.py).
SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
# The sentence IDs of docs/spike-report.md §1; the owner records each as spike/recordings/<id>.wav.
SENTENCE_IDS = (
    "te-20", "te-60", "te-62", "hi-20", "hi-60", "te-demo", "te-children", "te-income-range",
    "te-yes", "te-ration", "te-left", "hi-hinglish", "hi-daily", "en-indian", "te-noise",
)
CONFIDENCE_FIELDS = ("confidence", "language_probability")
HEADERS = ["id", "transcript", "confidence returned?", "language code", "latency ms", "Bharosa read"]


def transcribe(audio: bytes, settings: Mapping[str, str], opener: Opener, clock: Any = time.perf_counter) -> dict[str, Any]:
    fields = {
        "model": settings.get("SARVAM_STT_MODEL", "").strip() or "saaras:v3",
        "mode": settings.get("SARVAM_STT_MODE", "").strip() or "codemix",
        "language_code": settings.get("SARVAM_STT_LANGUAGE", "").strip() or "unknown",
    }
    body, content_type = multipart(fields, "file", "audio.wav", audio)
    headers = {"api-subscription-key": require(settings, "SARVAM_API_KEY"), "Content-Type": content_type}
    started = clock()
    try:
        response = opener(SARVAM_STT_URL, headers, body, 30.0)
        payload = json.loads(response.read().decode("utf-8"))
    except Exception as failure:  # noqa: BLE001  (any failure becomes one row, never a stack trace)
        return {"error": failure_name(failure)}
    return {"payload": payload, "ms": round((clock() - started) * 1000)}


def failure_name(failure: Exception) -> str:
    """The HTTP status or the error's type, never a body: a reply could echo the request."""
    code = getattr(failure, "code", None)
    return f"HTTP {code}" if isinstance(code, int) else type(failure).__name__


def row(sentence_id: str, result: Optional[dict[str, Any]], read: Mapping[str, Any]) -> list[str]:
    if result is None:
        return [sentence_id, "(no recording)", "", "", "", ""]
    if "error" in result:
        return [sentence_id, f"(failed: {result['error']})", "", "", "", ""]
    payload = result["payload"]
    found = [name for name in CONFIDENCE_FIELDS if name in payload]
    return [
        sentence_id,
        str(payload.get("transcript", "")),
        f"yes ({', '.join(found)})" if found else "no",
        str(payload.get("language_code", "")),
        str(result["ms"]),
        heard_text(read.get(sentence_id)),
    ]


def heard_text(facts: Any) -> str:
    if not isinstance(facts, dict) or not facts:
        return "nothing heard"
    return ", ".join(f"{name}={json.dumps(value, ensure_ascii=False)}" for name, value in facts.items())


def run(settings: Mapping[str, str], recordings: Path, opener: Opener, reader: Any = run_npm) -> str:
    results: dict[str, Optional[dict[str, Any]]] = {}
    for sentence_id in SENTENCE_IDS:
        path = recordings / f"{sentence_id}.wav"
        results[sentence_id] = transcribe(path.read_bytes(), settings, opener) if path.exists() else None
    heard_input = [
        {"id": sid, "text": str(r["payload"].get("transcript", ""))[:1000], "lang": sid.split("-")[0]}
        for sid, r in results.items()
        if r is not None and "payload" in r
    ]
    read = reader("spike:read", [], json.dumps(heard_input)) if heard_input else {}
    return table(HEADERS, [row(sid, results[sid], read) for sid in SENTENCE_IDS])


def main() -> int:
    try:
        settings = load_settings()
        require(settings, "SARVAM_API_KEY")
        print(run(settings, SPIKE / "recordings", urllib_opener))
    except SpikeError as problem:
        print(f"spike: {problem}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
