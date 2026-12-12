"""
@name speaking.py
@functionality Queues one turn's lines in order and changes the voice's language only after the lines already queued in the old language have played.
@layer agent (speech adapter only)
@see docs/voice-call.md (Agent behaviour), docs/decisions.md D58 (6), D61
"""

from __future__ import annotations

from typing import Any, Awaitable, Callable

from .flow import Utterance

VOICE_LANGS = frozenset({"te", "hi", "en"})

SwitchFn = Callable[[str], None]
SayFn = Callable[[Utterance], Any]
WaitFn = Callable[[list[Any]], Awaitable[None]]


async def queue_lines(lines: list[Utterance], current: str, switch: SwitchFn, say: SayFn, wait: WaitFn) -> list[Any]:
    """Every queued line is synthesised when it plays, not when it is queued, so switching the shared
    voice early would speak an earlier line in the new language. Waiting first keeps each line in its own voice."""
    handles: list[Any] = []
    pending: list[Any] = []
    for line in lines:
        if not line.spoken or line.lang not in VOICE_LANGS:
            continue
        if line.lang != current:
            await wait(pending)
            pending = []
            switch(line.lang)
            current = line.lang
        handle = say(line)
        handles.append(handle)
        pending.append(handle)
    return handles
