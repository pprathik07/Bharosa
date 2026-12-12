"""
@name test_flow.py
@functionality CallFlow with a fake /turn: disclosure cannot be interrupted, budget turns speech into text, engine failure ends with the notice, events after the end never reach /turn.
@layer agent tests
@see docs/voice-call.md (Agent behaviour, Failure behaviour), docs/decisions.md D50, D51, D61
"""

from __future__ import annotations

import asyncio
import unittest
from typing import Any

from bharosa_call.caps import TtsBudget
from bharosa_call.flow import CallFlow
from bharosa_call.turn_client import TurnUnavailable


def line(key: str, text: str = "x") -> dict[str, Any]:
    return {"key": key, "lang": "en", "text": text, "clip": None}


def reply(lines: list[dict[str, Any]], end: bool = False, notice: Any = None) -> dict[str, Any]:
    return {"sessionId": "s", "state": "DESCRIBE", "lines": lines, "view": {"state": "DESCRIBE"}, "notice": notice, "end": end}


class FakeTurn:
    def __init__(self, replies: list[Any]) -> None:
        self.replies = replies
        self.bodies: list[dict[str, Any]] = []

    async def post(self, body: dict[str, Any]) -> dict[str, Any]:
        self.bodies.append(body)
        nxt = self.replies.pop(0)
        if isinstance(nxt, Exception):
            raise nxt
        return nxt


def run(coro: Any) -> Any:
    return asyncio.run(coro)


class FlowTest(unittest.TestCase):
    def test_start_sends_lang_and_disclosure_is_not_interruptible(self) -> None:
        fake = FakeTurn([reply([line("call_disclosure"), line("greeting")])])
        plan = run(CallFlow("room1", fake.post, TtsBudget(100)).start("te"))
        self.assertEqual(fake.bodies[0], {"sessionId": "room1", "event": {"type": "START"}, "lang": "te"})
        self.assertEqual([u.interruptible for u in plan.utterances], [False, True])
        self.assertEqual(plan.message, {"kind": "view", "view": {"state": "DESCRIBE"}})

    def test_transcript_has_no_invented_confidence_and_is_capped(self) -> None:
        fake = FakeTurn([reply([])])
        run(CallFlow("r", fake.post, TtsBudget(100)).transcript("a" * 5000, "speech"))
        event = fake.bodies[0]["event"]
        self.assertIsNone(event["confidence"])
        self.assertEqual(len(event["text"]), 1000)
        self.assertEqual(event["channel"], "speech")

    def test_budget_spent_means_text_only(self) -> None:
        fake = FakeTurn([reply([line("a", "12345"), line("b", "123456")])])
        plan = run(CallFlow("r", fake.post, TtsBudget(10)).start("en"))
        self.assertEqual([u.spoken for u in plan.utterances], [True, False])

    def test_engine_down_says_cached_notice_and_ends(self) -> None:
        notice = line("call_service_down", "sorry")
        fake = FakeTurn([reply([line("greeting")], notice=notice), TurnUnavailable("x")])
        flow = CallFlow("r", fake.post, TtsBudget(100))

        async def go() -> Any:
            await flow.start("en")
            return await flow.transcript("35", "typed")

        plan = run(go())
        self.assertTrue(plan.end and flow.ended)
        self.assertEqual(plan.message, {"kind": "unavailable"})
        self.assertEqual([u.key for u in plan.utterances], ["call_service_down"])

    def test_engine_down_before_any_notice_just_ends(self) -> None:
        plan = run(CallFlow("r", FakeTurn([TurnUnavailable("x")]).post, TtsBudget(100)).start("en"))
        self.assertEqual(plan.utterances, [])
        self.assertTrue(plan.end)

    def test_nothing_reaches_turn_after_the_end(self) -> None:
        fake = FakeTurn([reply([line("goodbye")], end=True)])
        flow = CallFlow("r", fake.post, TtsBudget(100))

        async def go() -> None:
            await flow.start("en")
            await flow.silence()
            await flow.time_up()
            await flow.hang_up()

        run(go())
        self.assertEqual(len(fake.bodies), 1)

    def test_hang_up_sends_end_once_and_ignores_errors(self) -> None:
        fake = FakeTurn([TurnUnavailable("x")])
        flow = CallFlow("r", fake.post, TtsBudget(100))

        async def go() -> None:
            await flow.hang_up()
            await flow.hang_up()

        run(go())
        self.assertEqual(fake.bodies, [{"sessionId": "r", "event": {"type": "END"}}])

    def test_events_map_to_contract_types(self) -> None:
        fake = FakeTurn([reply([]), reply([]), reply([])])
        flow = CallFlow("r", fake.post, TtsBudget(100))

        async def go() -> None:
            await flow.silence()
            await flow.stt_failed()
            await flow.time_up()

        run(go())
        self.assertEqual([b["event"] for b in fake.bodies], [{"type": "NO_REPLY"}, {"type": "ERROR", "kind": "stt"}, {"type": "TIME_UP"}])

    def test_events_are_serialised(self) -> None:
        order: list[str] = []

        async def slow_post(body: dict[str, Any]) -> dict[str, Any]:
            order.append("in:" + body["event"]["type"])
            await asyncio.sleep(0.01)
            order.append("out:" + body["event"]["type"])
            return reply([])

        flow = CallFlow("r", slow_post, TtsBudget(100))

        async def go() -> None:
            await asyncio.gather(flow.silence(), flow.transcript("hi", "speech"))

        run(go())
        self.assertEqual(order, ["in:NO_REPLY", "out:NO_REPLY", "in:TRANSCRIPT", "out:TRANSCRIPT"])

    def test_hang_up_waits_for_the_turn_in_flight(self) -> None:
        # END must never overtake a transcript: the engine would drop the session and the answer would 404.
        order: list[str] = []

        async def slow_post(body: dict[str, Any]) -> dict[str, Any]:
            order.append("in:" + body["event"]["type"])
            await asyncio.sleep(0.01)
            order.append("out:" + body["event"]["type"])
            return reply([])

        flow = CallFlow("r", slow_post, TtsBudget(100))

        async def go() -> None:
            await asyncio.gather(flow.transcript("hi", "speech"), flow.hang_up())

        run(go())
        self.assertEqual(order, ["in:TRANSCRIPT", "out:TRANSCRIPT", "in:END", "out:END"])

    def test_turn_time_is_reported_as_whole_milliseconds(self) -> None:
        reported: list[int] = []
        ticks = iter([1.0, 1.0125])
        flow = CallFlow("r", FakeTurn([reply([])]).post, TtsBudget(100), on_turn_ms=reported.append, clock=lambda: next(ticks))
        run(flow.silence())
        self.assertEqual(reported, [12])

    def test_a_line_marked_not_to_speak_stays_text_and_costs_no_budget(self) -> None:
        budget = TtsBudget(10)
        mixed = {**line("readback_line", "abcdefghij"), "speak": False}
        plan = run(CallFlow("r", FakeTurn([reply([mixed, line("goodbye", "abcdefghij")])]).post, budget).silence())
        self.assertEqual([u.spoken for u in plan.utterances], [False, True])


if __name__ == "__main__":
    unittest.main()
