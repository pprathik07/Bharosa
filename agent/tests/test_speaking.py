"""
@name test_speaking.py
@functionality A turn's lines are queued in order, and the voice changes language only after every line already queued in the old language has finished playing.
@layer agent tests
@see agent/bharosa_call/speaking.py, docs/voice-call.md (Agent behaviour), docs/decisions.md D58 (6), D61
"""

from __future__ import annotations

import asyncio
import unittest
from typing import Any

from bharosa_call.flow import Utterance
from bharosa_call.speaking import queue_lines


def line(lang: str, text: str, spoken: bool = True) -> Utterance:
    return Utterance(key="k", text=text, lang=lang, clip=None, interruptible=True, spoken=spoken)


class FakeVoice:
    """Records every switch, every say and every wait, in the order they happen."""

    def __init__(self) -> None:
        self.events: list[str] = []
        self.voice = "te"

    def switch(self, lang: str) -> None:
        self.voice = lang
        self.events.append(f"switch {lang}")

    def say(self, utterance: Utterance) -> Any:
        self.events.append(f"say {utterance.text} in {self.voice}")
        done: asyncio.Future[None] = asyncio.get_running_loop().create_future()
        done.set_result(None)
        return done

    async def wait(self, handles: list[Any]) -> None:
        self.events.append(f"wait {len(handles)}")
        for handle in handles:
            await handle


class QueueLinesTest(unittest.TestCase):
    def run_lines(self, lines: list[Utterance], current: str = "te") -> FakeVoice:
        voice = FakeVoice()
        voice.voice = current
        asyncio.run(queue_lines(lines, current, voice.switch, voice.say, voice.wait))
        return voice

    def test_one_language_queues_everything_without_waiting(self) -> None:
        voice = self.run_lines([line("te", "a"), line("te", "b")])
        self.assertEqual(voice.events, ["say a in te", "say b in te"])

    def test_language_change_waits_for_the_old_lines_before_switching(self) -> None:
        voice = self.run_lines([line("te", "a"), line("te", "b"), line("hi", "c"), line("en", "d")])
        self.assertEqual(
            voice.events,
            ["say a in te", "say b in te", "wait 2", "switch hi", "say c in hi", "wait 1", "switch en", "say d in en"],
        )

    def test_first_line_in_another_language_switches_at_once(self) -> None:
        voice = self.run_lines([line("hi", "a")], current="te")
        self.assertEqual(voice.events, ["wait 0", "switch hi", "say a in hi"])

    def test_unspoken_and_unknown_language_lines_are_skipped(self) -> None:
        voice = self.run_lines([line("te", "a", spoken=False), line("xx", "b"), line("te", "c")])
        self.assertEqual(voice.events, ["say c in te"])

    def test_returns_every_handle_for_the_hang_up_wait(self) -> None:
        voice = FakeVoice()

        async def go() -> int:
            handles = await queue_lines([line("te", "a"), line("hi", "b")], "te", voice.switch, voice.say, voice.wait)
            return len(handles)

        self.assertEqual(asyncio.run(go()), 2)


if __name__ == "__main__":
    unittest.main()
