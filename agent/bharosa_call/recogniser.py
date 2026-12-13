"""
@name recogniser.py
@functionality Builds the Sarvam recogniser so her sentence ends when LiveKit's voice detector hears her stop: Sarvam is flushed then, instead of waiting for its own server to decide.
@layer agent (speech adapter only)
@see docs/decisions.md D115, D100, D58
"""

from __future__ import annotations

from dataclasses import replace
from typing import Any

from livekit.agents import stt as lk_stt
from livekit.plugins import sarvam

from bharosa_call.config import AgentConfig


class FlushedSarvamSTT(sarvam.STT):
    """Sarvam that LiveKit may flush at her end of speech (D115).

    The plugin (1.9.1) sends a flush only with `flush_signal`, and LiveKit asks for one only from an
    STT marked `manual_flush`, which the plugin never sets. Without both, a turn waited for Sarvam's
    server end-of-speech, which on 13 Dec never came until she hung up.
    """

    def __init__(self, **options: Any) -> None:
        super().__init__(flush_signal=True, **options)

    @property
    def capabilities(self) -> lk_stt.STTCapabilities:
        return replace(super().capabilities, manual_flush=True)


def build_stt(cfg: AgentConfig, lang: str, api_key: str | None = None) -> lk_stt.STT:
    """The call's recogniser for her language, with the owner's model, mode, keyterms and prompt."""
    options: dict[str, Any] = {"model": cfg.stt_model, "mode": cfg.stt_mode, "language": cfg.stt_language_for(lang)}
    if cfg.stt_keyterms:
        options["keyterms"] = list(cfg.stt_keyterms)
    if cfg.stt_prompt:
        options["prompt"] = cfg.stt_prompt
    if api_key is not None:
        options["api_key"] = api_key
    return FlushedSarvamSTT(**options)
