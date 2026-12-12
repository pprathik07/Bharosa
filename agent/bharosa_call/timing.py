"""
@name timing.py
@functionality The call's timing numbers (D63): measures one turn (end of her speech, final transcript, /turn round trip, first audio) and prints only fixed names with whole milliseconds, one line per turn and p50/max per call.
@layer agent (speech adapter only)
@see docs/voice-call.md (Timing), docs/decisions.md D63, edge.md N8
"""

from __future__ import annotations

import statistics
from typing import Callable, Mapping, Optional

TIMING_NAMES = ("stt_final_ms", "turn_ms", "tts_first_audio_ms")
Values = Mapping[str, Optional[int]]


class TurnClock:
    """One turn at a time; a typed turn has no recognition time, so stt_final_ms stays empty."""

    def __init__(self, now: Callable[[], float]) -> None:
        self._now = now
        self._speech_end: Optional[float] = None
        self._final: Optional[float] = None
        self._turn_ms: Optional[int] = None
        self._reply: Optional[float] = None

    def speech_ended(self, at: Optional[float] = None) -> None:
        """`at` is LiveKit's backdated speech-end time when it has one: closer to when she stopped."""
        self._speech_end = self._now() if at is None else at

    def transcript_final(self) -> None:
        self._final = self._now()

    def turn_answered(self, ms: int, speaking: bool = False) -> Optional[dict[str, Optional[int]]]:
        """/turn replied after `ms`; the wait for Bharosa's first audio starts now.

        While Bharosa is still speaking the previous line, this reply's audio starts whenever that line
        ends, so it has no first-audio time of its own: the turn is finished now with `-` (D73).
        """
        self._turn_ms = ms
        self._reply = self._now()
        if not speaking:
            return None
        return self._finish(None)

    def audio_started(self) -> Optional[dict[str, Optional[int]]]:
        """The finished turn's numbers, once; None when no reply is waiting for its first audio."""
        if self._reply is None:
            return None
        return self._finish(round((self._now() - self._reply) * 1000))

    def _finish(self, first_audio_ms: Optional[int]) -> dict[str, Optional[int]]:
        stt: Optional[int] = None
        if self._speech_end is not None and self._final is not None:
            # A streaming recogniser can finalise before the speech-end event arrives: that is no wait at all.
            stt = max(0, round((self._final - self._speech_end) * 1000))
        values = {"stt_final_ms": stt, "turn_ms": self._turn_ms, "tts_first_audio_ms": first_audio_ms}
        self._speech_end = self._final = self._reply = None
        self._turn_ms = None
        return values


class CallTimings:
    def __init__(self) -> None:
        self.turns = 0
        self._summarised = False
        self._values: dict[str, list[int]] = {name: [] for name in TIMING_NAMES}

    def add(self, values: Values) -> None:
        checked(values)
        self.turns += 1
        for name in TIMING_NAMES:
            value = values.get(name)
            if value is not None:
                self._values[name].append(value)

    def summary_once(self) -> Optional[str]:
        """The `timing call` line the first time it is asked for; the hang-up and LiveKit's shutdown both ask (D73)."""
        if self._summarised:
            return None
        self._summarised = True
        return call_line(self)

    def p50_max(self, name: str) -> tuple[Optional[int], Optional[int]]:
        values = self._values[name]
        return (round(statistics.median(values)), max(values)) if values else (None, None)


def checked(values: Values) -> Values:
    """Only the fixed names and whole numbers may ever reach a printed line (N8 as amended by D63)."""
    if set(values) - set(TIMING_NAMES):
        raise ValueError("timing values may only use the fixed names")
    for value in values.values():
        if value is not None and (not isinstance(value, int) or isinstance(value, bool)):
            raise ValueError("timing values must be whole milliseconds")
    return values


def number(value: Optional[int]) -> str:
    return "-" if value is None else str(value)


def turn_line(values: Values) -> str:
    checked(values)
    return "timing turn " + " ".join(f"{name}={number(values.get(name))}" for name in TIMING_NAMES)


def call_line(timings: CallTimings) -> str:
    parts = [f"timing call turns={timings.turns}"]
    for name in TIMING_NAMES:
        p50, top = timings.p50_max(name)
        parts.append(f"{name} p50={number(p50)} max={number(top)}")
    return " ".join(parts)
