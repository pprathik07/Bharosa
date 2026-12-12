"""
@name flow.py
@functionality One call's flow: every event goes to /turn and comes back as a Plan (lines to say, the view to publish, end or not). No rules, no text of its own.
@layer agent (speech adapter only)
@see docs/voice-call.md (Agent behaviour, Failure behaviour), docs/decisions.md D46, D49, D50, D61
"""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Optional

from .caps import TtsBudget
from .turn_client import TurnUnavailable

PostFn = Callable[[dict[str, Any]], Awaitable[dict[str, Any]]]
TurnMsFn = Callable[[int], None]

# The only line she cannot talk over: who and what this is (D50).
UNINTERRUPTIBLE_KEYS = frozenset({"call_disclosure"})


@dataclass(frozen=True)
class Utterance:
    key: str
    text: str
    lang: str
    clip: Optional[str]
    interruptible: bool
    # False once the speech budget is spent (D51) or when /turn marks the line `speak: false` because
    # it mixes two Indic scripts (D58 (5), D63): the line is still on the page as text.
    spoken: bool


@dataclass(frozen=True)
class Plan:
    utterances: list[Utterance] = field(default_factory=list)
    message: Optional[dict[str, Any]] = None
    end: bool = False


class CallFlow:
    """Serialises events for one room: a silence and a transcript never reach /turn at the same time."""

    def __init__(
        self,
        session_id: str,
        post: PostFn,
        budget: TtsBudget,
        on_turn_ms: Optional[TurnMsFn] = None,
        clock: Callable[[], float] = time.perf_counter,
    ) -> None:
        self._session_id = session_id
        self._post = post
        self._budget = budget
        self._on_turn_ms = on_turn_ms
        self._clock = clock
        self._lock = asyncio.Lock()
        self._notice: Optional[dict[str, Any]] = None
        self.ended = False

    def _utterance(self, line: dict[str, Any]) -> Utterance:
        text = str(line.get("text", ""))
        return Utterance(
            key=str(line.get("key", "")),
            text=text,
            lang=str(line.get("lang", "")),
            clip=line.get("clip") if isinstance(line.get("clip"), str) else None,
            interruptible=line.get("key") not in UNINTERRUPTIBLE_KEYS,
            spoken=line.get("speak") is not False and self._budget.take(len(text)),
        )

    def _unavailable(self) -> Plan:
        # The engine is gone: say the notice it gave us earlier (if any), tell the page, and leave.
        self.ended = True
        notice = [self._utterance(self._notice)] if self._notice is not None else []
        return Plan(utterances=notice, message={"kind": "unavailable"}, end=True)

    async def _turn(self, event: dict[str, Any], lang: Optional[str] = None) -> Plan:
        async with self._lock:
            if self.ended:
                return Plan(end=True)
            body: dict[str, Any] = {"sessionId": self._session_id, "event": event}
            if lang is not None:
                body["lang"] = lang
            started = self._clock()
            try:
                reply = await self._post(body)
            except TurnUnavailable:
                return self._unavailable()
            if self._on_turn_ms is not None:
                self._on_turn_ms(round((self._clock() - started) * 1000))
            if isinstance(reply.get("notice"), dict):
                self._notice = reply["notice"]
            self.ended = bool(reply["end"])
            utterances = [self._utterance(line) for line in reply["lines"] if isinstance(line, dict)]
            return Plan(utterances=utterances, message={"kind": "view", "view": reply["view"]}, end=self.ended)

    async def start(self, lang: str) -> Plan:
        return await self._turn({"type": "START"}, lang)

    async def transcript(self, text: str, channel: str) -> Plan:
        # Sarvam gives no transcript confidence, so none is invented here (D61).
        return await self._turn({"type": "TRANSCRIPT", "text": text[:1000], "confidence": None, "channel": channel})

    async def silence(self) -> Plan:
        return await self._turn({"type": "NO_REPLY"})

    async def stt_failed(self) -> Plan:
        return await self._turn({"type": "ERROR", "kind": "stt"})

    async def time_up(self) -> Plan:
        return await self._turn({"type": "TIME_UP"})

    async def hang_up(self) -> None:
        """She left: the engine forgets the call. Errors do not matter any more. Under the lock, so END
        never overtakes a turn in flight (the engine would drop the session before answering it)."""
        async with self._lock:
            if self.ended:
                return
            self.ended = True
            try:
                await self._post({"sessionId": self._session_id, "event": {"type": "END"}})
            except TurnUnavailable:
                pass
