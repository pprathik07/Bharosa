"""
@name livekit_check.py
@functionality `agent/.venv/Scripts/python spike/livekit_check.py`: re-runs the offline package checks of 8 Dec (imports, and the Sarvam and Cartesia options the agent uses) after any package upgrade. Needs no key and opens no connection.
@layer spike (measurement only; no rules, no scheme data)
@see docs/spike-report.md §3, docs/voice-call.md (Running it), docs/decisions.md D61, D62
"""

from __future__ import annotations

import inspect
import sys
from typing import Callable

from spike_common import table

# Never sent anywhere: the plugins only check that a key is present when they are built.
OFFLINE_KEY = "offline-check"
VOICE = "offline-voice"
Check = tuple[str, Callable[[], str]]


def checks() -> list[Check]:
    from livekit import agents
    from livekit.agents import AgentSession
    from livekit.plugins import cartesia, sarvam

    def stt(model: str, with_keyterms: bool) -> str:
        options: dict[str, object] = {"api_key": OFFLINE_KEY, "model": model, "mode": "codemix", "language": "unknown"}
        if with_keyterms:
            options["keyterms"] = ["sample"]
        sarvam.STT(**options)
        return "accepted"

    def tts_switch() -> str:
        bulbul = sarvam.TTS(api_key=OFFLINE_KEY, target_language_code="en-IN")
        voice = cartesia.TTS(api_key=OFFLINE_KEY, model="sonic-3.6-2026-08-27", language="en", voice=VOICE)
        for code, lang in (("te-IN", "te"), ("hi-IN", "hi"), ("en-IN", "en")):
            bulbul.update_options(target_language_code=code)
            voice.update_options(language=lang, voice=VOICE)
        return "te, hi, en accepted"

    return [
        ("livekit-agents version", lambda: str(agents.__version__)),
        ("Sarvam STT saaras:v3 codemix, language unknown", lambda: stt("saaras:v3", False)),
        ("Sarvam STT saaras:v3 with keyterms", lambda: stt("saaras:v3", True)),
        ("Sarvam STT saaras:v4 with keyterms", lambda: stt("saaras:v4", True)),
        ("Bulbul and Cartesia switch language", tts_switch),
        ("session.say takes audio=", lambda: "yes" if "audio" in inspect.signature(AgentSession.say).parameters else "no"),
    ]


def outcome(probe: Callable[[], str]) -> str:
    try:
        return probe()
    except Exception as failure:  # noqa: BLE001  (each check reports, none stops the others)
        return f"refused: {type(failure).__name__}: {str(failure)[:120]}"


def main() -> int:
    try:
        rows = [[name, outcome(probe)] for name, probe in checks()]
    except ImportError as missing:
        print(f"spike: livekit packages not importable ({missing.name}); run with agent/.venv's Python", file=sys.stderr)
        return 1
    print(table(["Check", "Result"], rows))
    return 0


if __name__ == "__main__":
    sys.exit(main())
