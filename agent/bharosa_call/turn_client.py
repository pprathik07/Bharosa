"""
@name turn_client.py
@functionality Posts one event to the turn service and returns its reply; any failure (down, slow, refused, malformed) is TurnUnavailable.
@layer agent (speech adapter only)
@see docs/voice-call.md (`/turn` contract), docs/decisions.md D46, D61
"""

from __future__ import annotations

import asyncio
import json
import urllib.error
import urllib.request
from typing import Any

REPLY_FIELDS = ("sessionId", "state", "lines", "view", "notice", "end")


class TurnUnavailable(Exception):
    """The engine did not answer usefully; the call ends with the cached notice (voice-call.md)."""


def check_reply(body: Any) -> dict[str, Any]:
    """Only the shape the agent relies on; the turn service already validated the rest with zod."""
    if not isinstance(body, dict) or any(f not in body for f in REPLY_FIELDS):
        raise TurnUnavailable("bad reply")
    if not isinstance(body["lines"], list) or not isinstance(body["end"], bool):
        raise TurnUnavailable("bad reply")
    return body


class TurnClient:
    """Standard library only, so the flow can be tested without installing LiveKit."""

    def __init__(self, url: str, token: str, timeout_seconds: float) -> None:
        self._url = url
        self._token = token
        self._timeout = timeout_seconds

    def _post_sync(self, body: dict[str, Any]) -> dict[str, Any]:
        request = urllib.request.Request(
            self._url,
            data=json.dumps(body).encode("utf-8"),
            headers={"content-type": "application/json", "x-turn-token": self._token},
            method="POST",
        )
        try:
            with urllib.request.urlopen(request, timeout=self._timeout) as response:  # noqa: S310 (loopback URL from config)
                return check_reply(json.loads(response.read().decode("utf-8")))
        except (urllib.error.URLError, TimeoutError, ValueError, OSError) as error:
            # Only the kind of failure: the request may hold her words (N8).
            raise TurnUnavailable(type(error).__name__) from None

    async def post(self, body: dict[str, Any]) -> dict[str, Any]:
        return await asyncio.to_thread(self._post_sync, body)
