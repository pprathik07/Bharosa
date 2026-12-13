"""
@name config.py
@functionality Reads the agent's settings from agent/.env and the environment: the turn service, caps, speech models and the owner's own voices.
@layer agent (speech adapter only)
@see docs/voice-call.md (Speech settings, Keys), docs/decisions.md D51, D61, edge.md N12
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping

LANGS = ("te", "hi", "en")
SARVAM_LANG = {"te": "te-IN", "hi": "hi-IN", "en": "en-IN"}
# SARVAM_STT_LANGUAGE value meaning "the language she picked on /call" (D100).
STT_FOLLOWS_CALL = "call"
MIN_TOKEN_LENGTH = 16
# LiveKit's DEBUG lines carry the spoken text, which holds her values; never log below INFO (D70, N8).
AGENT_LOG_LEVEL = "INFO"
# Sarvam accepts keyterms with this model only (docs.sarvam.ai speech-to-text, and the plugin's own check).
KEYTERMS_MODELS = frozenset({"saaras:v4"})
# The named speeds the installed Cartesia plugin accepts besides a number (TTSVoiceSpeed, plugin 1.9.1; D91).
CARTESIA_SPEED_NAMES = frozenset({"slowest", "slow", "normal", "fast", "fastest"})
# sonic-3 models take only a number in this range (plugin 1.9.1, models._is_sonic_3 and _check_generation_config; D114).
SONIC_3_PREFIX = "sonic-3"
SONIC_3_SPEED_MIN = 0.6
SONIC_3_SPEED_MAX = 2.0
# The Sarvam plugin's own default pace (plugin 1.9.1).
DEFAULT_SARVAM_PACE = 1.0
# LiveKit interruption strategies (D71); "auto" leaves the choice to LiveKit.
INTERRUPTION_MODES = ("adaptive", "vad", "auto")
# The worker cannot join a room or speak without these; checked before LiveKit starts so the owner
# sees one line naming the setting instead of a stack trace.
REQUIRED_KEYS = ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "SARVAM_API_KEY", "CARTESIA_API_KEY")
# public/clips in this repo, wherever the worker is started from.
DEFAULT_CLIPS_DIR = Path(__file__).resolve().parents[2] / "public" / "clips"


def parse_env(text: str) -> dict[str, str]:
    """KEY=VALUE lines; comments and blanks skipped; surrounding quotes removed."""
    out: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
            value = value[1:-1]
        out[key.strip()] = value
    return out


def load_env_file(path: Path) -> None:
    """A missing file is fine; a value already set in the environment wins; empty means unset."""
    if not path.exists():
        return
    for key, value in parse_env(path.read_text(encoding="utf-8")).items():
        if value and not os.environ.get(key):
            os.environ[key] = value


def _seconds(env: Mapping[str, str], name: str) -> float | None:
    """A positive number of seconds, or None (LiveKit's own default) when empty or unreadable."""
    try:
        value = float(env.get(name, "").strip())
    except ValueError:
        return None
    return value if value > 0 else None


# D76: LiveKit's fixed 0.5 s cut her answers in two ("1 ... 1 lakh"). Dynamic endpointing learns her
# usual pause between these bounds; an owner setting for a language replaces a bound (D63).
CALL_ENDPOINTING: dict[str, Any] = {"mode": "dynamic", "min_delay": 0.9, "max_delay": 2.5}


def _endpointing(env: Mapping[str, str]) -> dict[str, dict[str, Any]]:
    """Per-language endpointing (D58 (6), D63, D76): the call's defaults, then the delays the owner set."""
    out: dict[str, dict[str, Any]] = {}
    for lang in LANGS:
        delays = {"min_delay": _seconds(env, f"{lang.upper()}_MIN_ENDPOINTING"), "max_delay": _seconds(env, f"{lang.upper()}_MAX_ENDPOINTING")}
        out[lang] = {**CALL_ENDPOINTING, **{name: value for name, value in delays.items() if value is not None}}
    return out


def _flag(env: Mapping[str, str], name: str) -> bool:
    """An owner's on/off switch, off unless set: RECORD_CALLS (D74), THINKING_SOUND (D91)."""
    value = env.get(name, "").strip().lower() or "false"
    if value not in ("true", "false"):
        raise ConfigError(f"{name} must be true or false")
    return value == "true"


def _cartesia_speed(env: Mapping[str, str], model: str) -> float | str | None:
    """Empty keeps Cartesia's own pace: the setting is not passed at all (D91)."""
    value = env.get("CARTESIA_SPEED", "").strip().lower()
    if not value:
        return None
    # The plugin refuses a speed name for sonic-3 only when a call starts; refuse it here instead (D114).
    if model.startswith(SONIC_3_PREFIX):
        try:
            speed = float(value)
        except ValueError:
            speed = 0.0
        if not SONIC_3_SPEED_MIN <= speed <= SONIC_3_SPEED_MAX:
            raise ConfigError(f"CARTESIA_SPEED must be a number from {SONIC_3_SPEED_MIN} to {SONIC_3_SPEED_MAX} for {model} (1.0 is Cartesia's own pace), or empty")
        return speed
    if value in CARTESIA_SPEED_NAMES:
        return value
    try:
        return float(value)
    except ValueError:
        raise ConfigError("CARTESIA_SPEED must be a number or slowest/slow/normal/fast/fastest, or empty for Cartesia's default") from None


def _sarvam_pace(env: Mapping[str, str]) -> float:
    value = env.get("SARVAM_TTS_PACE", "").strip()
    try:
        pace = float(value) if value else DEFAULT_SARVAM_PACE
    except ValueError:
        pace = 0.0
    if pace <= 0:
        raise ConfigError("SARVAM_TTS_PACE must be a number above 0, or empty for 1.0")
    return pace


def _interruption_mode(env: Mapping[str, str]) -> str:
    mode = env.get("INTERRUPTION_MODE", "").strip().lower() or "adaptive"
    if mode not in INTERRUPTION_MODES:
        raise ConfigError("INTERRUPTION_MODE must be adaptive, vad or auto")
    return mode


def _int(env: Mapping[str, str], name: str, default: int, low: int) -> int:
    try:
        value = int(env.get(name, "") or default)
    except ValueError:
        return default
    return value if value >= low else default


class ConfigError(Exception):
    """A setting the call cannot run without is missing; the message names it, never its value."""


def startup_problem(env: Mapping[str, str]) -> str | None:
    """One line naming the first missing or wrong setting, or None when the worker can start."""
    for name in REQUIRED_KEYS:
        if not env.get(name, "").strip():
            return f"{name} is not set in agent/.env"
    try:
        AgentConfig.from_env(env)
    except ConfigError as problem:
        return str(problem)
    return None


@dataclass(frozen=True)
class AgentConfig:
    turn_url: str
    turn_token: str
    default_lang: str
    max_call_seconds: int
    max_tts_chars: int
    silence_seconds: int
    turn_timeout_seconds: float
    stt_model: str
    stt_mode: str
    stt_language: str
    stt_keyterms: tuple[str, ...]
    cartesia_model: str
    sarvam_tts_model: str
    voices: dict[str, str] = field(default_factory=dict)
    sarvam_speakers: dict[str, str] = field(default_factory=dict)
    clips_dir: Path = DEFAULT_CLIPS_DIR
    stt_prompt: str | None = None
    endpointing: dict[str, dict[str, Any]] = field(default_factory=dict)
    interruption_mode: str = "adaptive"
    record_calls: bool = False
    cartesia_speed: float | str | None = None
    sarvam_pace: float = DEFAULT_SARVAM_PACE
    thinking_sound: bool = False

    @staticmethod
    def from_env(env: Mapping[str, str]) -> AgentConfig:
        token = env.get("TURN_TOKEN", "").strip()
        if len(token) < MIN_TOKEN_LENGTH:
            raise ConfigError("TURN_TOKEN is not set in agent/.env (16+ characters, the same value as in server/.env)")
        voices = {lang: env.get(f"CARTESIA_VOICE_{lang.upper()}", "").strip() for lang in LANGS}
        if not any(voices.values()):
            raise ConfigError("no CARTESIA_VOICE_TE / _HI / _EN set in agent/.env (use your own voices, N12)")
        lang = env.get("CALL_DEFAULT_LANG", "te").strip()
        keyterms = tuple(t.strip() for t in env.get("SARVAM_STT_KEYTERMS", "").split(",") if t.strip())
        stt_model = env.get("SARVAM_STT_MODEL", "saaras:v3").strip()
        cartesia_model = env.get("CARTESIA_MODEL", "sonic-3.6-2026-08-27").strip()
        if keyterms and stt_model not in KEYTERMS_MODELS:
            # The Sarvam plugin raises at the start of every call otherwise (checked 8 Dec, plugin 1.9.1).
            raise ConfigError("SARVAM_STT_KEYTERMS needs SARVAM_STT_MODEL=saaras:v4 in agent/.env, or leave the keyterms empty")
        return AgentConfig(
            turn_url=env.get("TURN_URL", "http://127.0.0.1:8787/turn").strip(),
            turn_token=token,
            default_lang=lang if lang in LANGS else "te",
            max_call_seconds=_int(env, "MAX_CALL_SECONDS", 360, 30),
            max_tts_chars=_int(env, "MAX_TTS_CHARS", 6000, 200),
            silence_seconds=_int(env, "SILENCE_SECONDS", 8, 3),
            turn_timeout_seconds=5.0,
            stt_model=stt_model,
            stt_mode=env.get("SARVAM_STT_MODE", "codemix").strip(),
            stt_language=env.get("SARVAM_STT_LANGUAGE", "").strip() or STT_FOLLOWS_CALL,
            stt_keyterms=keyterms,
            cartesia_model=cartesia_model,
            sarvam_tts_model=env.get("SARVAM_TTS_MODEL", "bulbul:v3").strip(),
            voices={k: v for k, v in voices.items() if v},
            sarvam_speakers={lang: s for lang in LANGS if (s := env.get(f"SARVAM_TTS_SPEAKER_{lang.upper()}", "").strip())},
            clips_dir=Path(env["CLIPS_DIR"]) if env.get("CLIPS_DIR") else DEFAULT_CLIPS_DIR,
            stt_prompt=env.get("SARVAM_STT_PROMPT", "").strip() or None,
            endpointing=_endpointing(env),
            interruption_mode=_interruption_mode(env),
            record_calls=_flag(env, "RECORD_CALLS"),
            cartesia_speed=_cartesia_speed(env, cartesia_model),
            sarvam_pace=_sarvam_pace(env),
            thinking_sound=_flag(env, "THINKING_SOUND"),
        )

    def endpointing_for(self, lang: str) -> dict[str, Any]:
        """The call's endpointing for her language; a language Bharosa does not speak gets the defaults (D76)."""
        return dict(self.endpointing.get(lang, CALL_ENDPOINTING))

    def turn_handling_for(self, lang: str) -> dict[str, dict[str, Any]]:
        """AgentSession's turn_handling: the interruption strategy (D71) and her language's endpointing (D63)."""
        out: dict[str, dict[str, Any]] = {}
        if self.interruption_mode != "auto":
            out["interruption"] = {"mode": self.interruption_mode}
        if endpointing := self.endpointing_for(lang):
            out["endpointing"] = endpointing
        return out

    def stt_language_for(self, lang: str) -> str:
        """The recogniser's language: the call's own by default, or the value the owner wrote (D100)."""
        if self.stt_language == STT_FOLLOWS_CALL:
            return SARVAM_LANG.get(lang, SARVAM_LANG[self.default_lang])
        return self.stt_language

    def voice_for(self, lang: str) -> str:
        """Her language's voice, else any of the owner's voices: never an ID from elsewhere (N12)."""
        return self.voices.get(lang) or next(iter(self.voices.values()))
