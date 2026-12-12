"""
@name caps.py
@functionality Per-call limits and timers: the speech character budget, the silence timer and the call time cap.
@layer agent (speech adapter only)
@see docs/voice-call.md (Agent behaviour), docs/decisions.md D51, D61, D68
"""

from __future__ import annotations

import asyncio
from typing import Awaitable, Callable, Optional

Callback = Callable[[], Awaitable[None]]


class TtsBudget:
    """Characters sent to the voice provider per call; past the cap, lines are shown as text only."""

    def __init__(self, max_chars: int) -> None:
        self._left = max_chars

    def take(self, chars: int) -> bool:
        if chars > self._left:
            self._left = 0
            return False
        self._left -= chars
        return True


def silence_counts(agent_state: str, ended: bool, caller_has_mic: bool) -> bool:
    """Silence is timed only while Bharosa listens to a caller who has a microphone; typing takes longer (D68)."""
    return agent_state == "listening" and not ended and caller_has_mic


class OneShotTimer:
    """Fires the callback once after `seconds` unless disarmed first; re-arming restarts the wait."""

    def __init__(self, seconds: float, callback: Callback) -> None:
        self._seconds = seconds
        self._callback = callback
        self._task: Optional[asyncio.Task[None]] = None

    async def _wait(self) -> None:
        await asyncio.sleep(self._seconds)
        self._task = None
        await self._callback()

    def arm(self) -> None:
        self.disarm()
        self._task = asyncio.get_running_loop().create_task(self._wait())

    def disarm(self) -> None:
        if self._task is not None:
            self._task.cancel()
            self._task = None

    @property
    def armed(self) -> bool:
        return self._task is not None
