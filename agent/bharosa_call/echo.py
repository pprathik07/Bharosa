"""
@name echo.py
@functionality Tells Bharosa's own voice, coming back through the caller's speaker, apart from her answer: a turn heard while Bharosa spoke that only repeats words it has just played.
@layer agent (speech adapter only)
@see docs/decisions.md D76, D104, D121
"""

from __future__ import annotations

import unicodedata
from typing import Callable, Optional

ECHO_WINDOW_SECONDS = 15.0
# Echo arrives while a line plays or just after it; words finished longer ago are hers if she says them (D104).
ECHO_TAIL_SECONDS = 1.5
# A heard word this long or longer may be the start of a spoken one ("child" in "children").
_PREFIX_MIN = 3


def words(text: str) -> list[str]:
    """Split on spaces, then drop punctuation; Telugu and Hindi vowel signs stay inside the word."""
    out = []
    for raw in text.lower().split():
        word = "".join(ch for ch in raw if not unicodedata.category(ch).startswith(("P", "S")))
        if word:
            out.append(word)
    return out


def _matches(heard: str, said: str) -> bool:
    if heard == said:
        return True
    return len(heard) >= _PREFIX_MIN and said.startswith(heard)


def _always() -> bool:
    return True


class Spoken:
    """One line Bharosa queued: it can be echo only once it has started playing, and shortly after it ends."""

    def __init__(self, at: float, said: list[str], started: Callable[[], bool], clock: Callable[[], float]) -> None:
        self.at = at
        self.said = said
        self._started = started
        self._clock = clock
        self._ended: Optional[float] = None

    def finish(self) -> None:
        if self._ended is None:
            self._ended = self._clock()

    def audible(self, since: float, tail: float) -> bool:
        """Playing now, or finished no more than `tail` before `since` (the moment her turn began, D121)."""
        if not self._started():
            return False
        return self._ended is None or since - self._ended <= tail


class EchoGuard:
    """Remembers what Bharosa said aloud; nothing is logged or kept after the window."""

    def __init__(self, clock: Callable[[], float], window_seconds: float = ECHO_WINDOW_SECONDS, tail_seconds: float = ECHO_TAIL_SECONDS) -> None:
        self._clock = clock
        self._window = window_seconds
        self._tail = tail_seconds
        self._said: list[Spoken] = []

    def spoke(self, text: str, started: Callable[[], bool] = _always) -> Spoken:
        line = Spoken(self._clock(), words(text), started, self._clock)
        self._said.append(line)
        return line

    def _recent_words(self, since: float) -> list[str]:
        now = self._clock()
        self._said = [line for line in self._said if line.at >= now - self._window]
        return [word for line in self._said if line.audible(since, self._tail) for word in line.said]

    def is_echo(self, heard: str, started_while_speaking: bool, began_at: Optional[float] = None) -> bool:
        """Only a turn that began while Bharosa was speaking can be echo, and only if every word is one it has just played.

        The tail is measured from when her turn began, not from now: the turn reaches the guard only after the
        endpointing delay and the final transcript, by which time real echo's line has often finished (D121).
        """
        heard_words = words(heard)
        if not started_while_speaking or not heard_words:
            return False
        said = self._recent_words(self._clock() if began_at is None else began_at)
        return all(any(_matches(word, spoken) for spoken in said) for word in heard_words)
