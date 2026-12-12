"""
@name echo.py
@functionality Tells Bharosa's own voice, coming back through the caller's speaker, apart from her answer: a turn heard while Bharosa spoke that only repeats its recent words.
@layer agent (speech adapter only)
@see docs/decisions.md D76
"""

from __future__ import annotations

import unicodedata
from typing import Callable

ECHO_WINDOW_SECONDS = 15.0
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


class EchoGuard:
    """Remembers what Bharosa said aloud; nothing is logged or kept after the window."""

    def __init__(self, clock: Callable[[], float], window_seconds: float = ECHO_WINDOW_SECONDS) -> None:
        self._clock = clock
        self._window = window_seconds
        self._said: list[tuple[float, list[str]]] = []

    def spoke(self, text: str) -> None:
        self._said.append((self._clock(), words(text)))

    def _recent_words(self) -> list[str]:
        cutoff = self._clock() - self._window
        self._said = [(at, said) for at, said in self._said if at >= cutoff]
        return [word for _, said in self._said for word in said]

    def is_echo(self, heard: str, started_while_speaking: bool) -> bool:
        """Only a turn that began while Bharosa was speaking can be echo, and only if every word is Bharosa's."""
        heard_words = words(heard)
        if not started_while_speaking or not heard_words:
            return False
        said = self._recent_words()
        return all(any(_matches(word, spoken) for spoken in said) for word in heard_words)
