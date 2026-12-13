"""
@name test_scripted_call.py
@functionality A whole call with a fake recogniser and a fake voice, through the real turn service: bare yes refused, read-back with a correction by value, spoken verdicts, goodbye; a misheard age caught at the read-back.
@layer agent tests
@see docs/voice-call.md (Acceptance), docs/testing.md, docs/decisions.md D45, D61, D65

Needs Node and the repo's node_modules (npm install); no keys, no network, no LiveKit.
"""

from __future__ import annotations

import asyncio
import json
import os
import shutil
import socket
import subprocess
import time
import unittest
import urllib.request
from pathlib import Path
from typing import Any, Optional

from bharosa_call.caps import TtsBudget
from bharosa_call.flow import CallFlow, Plan
from bharosa_call.turn_client import TurnClient

REPO = Path(__file__).resolve().parents[2]
TOKEN = "scripted-" * 3
CASES = json.loads((REPO / "tests" / "fixtures" / "case-inputs.json").read_text(encoding="utf-8"))
# Read here only to check the verdict; the agent itself never sees scheme data (agentPurity.test.ts).
SCHEMES = json.loads((REPO / "data" / "schemes" / "telangana.json").read_text(encoding="utf-8"))["schemes"]
MISHEAR_SCHEME = "skills_training"


def free_port() -> int:
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        return int(probe.getsockname()[1])


class FakeVoice:
    """Stands in for Cartesia/Sarvam/clips and the room: records what would be said and shown."""

    def __init__(self) -> None:
        self.said: list[str] = []
        self.texts: list[str] = []
        self.views: list[dict[str, Any]] = []
        self.ended = False

    def play(self, plan: Plan) -> list[str]:
        if plan.message is not None and plan.message.get("kind") == "view":
            self.views.append(plan.message["view"])
        keys = [u.key for u in plan.utterances if u.spoken]
        self.said.extend(keys)
        self.texts.extend(u.text for u in plan.utterances if u.spoken)
        self.ended = self.ended or plan.end
        return keys


def facts(view: dict[str, Any]) -> dict[str, str]:
    return {row["fact"]: row["status"] for row in view["facts"]}


@unittest.skipIf(shutil.which("node") is None or not (REPO / "node_modules" / "tsx").exists(), "needs node and npm install")
class ScriptedCallTest(unittest.TestCase):
    proc: Optional[subprocess.Popen[bytes]] = None
    url = ""

    @classmethod
    def setUpClass(cls) -> None:
        port = free_port()
        env = {**os.environ, "TURN_TOKEN": TOKEN, "TURN_PORT": str(port), "MAX_CALLS_PER_DAY": "50"}
        cls.proc = subprocess.Popen(
            ["node", "--import", "tsx", "server/turn/main.ts"],
            cwd=REPO, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        cls.url = f"http://127.0.0.1:{port}/turn"
        deadline = time.monotonic() + 40
        while time.monotonic() < deadline:
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=1) as reply:
                    if reply.status == 200:
                        return
            except OSError:
                time.sleep(0.3)
        cls.tearDownClass()
        raise RuntimeError("turn service did not start")

    @classmethod
    def tearDownClass(cls) -> None:
        if cls.proc is not None:
            cls.proc.kill()
            cls.proc.wait(timeout=10)
            cls.proc = None

    def flow(self, session_id: str) -> CallFlow:
        return CallFlow(session_id, TurnClient(self.url, TOKEN, 5.0).post, TtsBudget(6000))

    def test_full_call_with_readback_and_refused_yes(self) -> None:
        asyncio.run(self._full_call())

    async def _full_call(self) -> None:
        call, voice = self.flow("scripted-en"), FakeVoice()
        answers = CASES["answers"]

        first = await call.start("en")
        self.assertEqual(voice.play(first)[:2], ["call_disclosure", "greeting"])
        self.assertFalse(first.utterances[0].interruptible)

        voice.play(await call.transcript(CASES["sampleSentence"], "speech"))
        self.assertEqual(facts(voice.views[-1])["maritalStatus"], "heard")

        # A bare yes is not an answer: the age is still missing and the question comes again.
        refused = voice.play(await call.transcript(CASES["bareReplies"][0], "speech"))
        self.assertIn("reask_value", refused)
        self.assertEqual(facts(voice.views[-1])["age"], "missing")

        for fact in ("age", "maritalStatus", "children", "landAcres", "monthlyIncome"):
            voice.play(await call.transcript(answers[fact], "speech"))
            self.assertEqual(facts(voice.views[-1])[fact], "confirmed")

        readback = voice.play(await call.transcript(answers["rationCard"], "typed"))
        self.assertEqual(voice.views[-1]["state"], "READBACK")
        self.assertEqual(readback[0], "readback_intro")
        self.assertEqual(readback[-1], "readback_prompt")

        voice.play(await call.transcript("age 40", "speech"))
        age_row = next(row for row in voice.views[-1]["facts"] if row["fact"] == "age")
        self.assertIn("40", json.dumps(age_row))

        verdicts = voice.play(await call.transcript(answers["readbackOk"], "speech"))
        spoken = [key for key in verdicts if key.startswith("call_result_")]
        self.assertEqual(len(spoken), len(voice.views[-1]["results"]))
        self.assertIn("sample_notice", verdicts)

        goodbye = await call.transcript(CASES["bareReplies"][4], "speech")
        self.assertIn("goodbye", voice.play(goodbye))
        self.assertTrue(voice.ended and call.ended)
        # Nothing reaches /turn once the call is over.
        self.assertEqual((await call.silence()).utterances, [])

    def test_a_misheard_age_is_caught_at_the_readback(self) -> None:
        # D65: the recogniser gives 20 where she said 60; only the read-back can catch it.
        rules = next(s for s in SCHEMES if s["id"] == MISHEAR_SCHEME)["rules"]
        bound = {r["condition"]["op"]: r["condition"]["value"] for r in rules if r["condition"].get("fact") == "age"}
        heard, said = 20, 60
        self.assertTrue(bound["gte"] <= heard <= bound["lte"])
        self.assertFalse(bound["gte"] <= said <= bound["lte"])
        self.assertEqual(asyncio.run(self._mishear("mishear-left", heard, None)), "QUALIFIES")
        self.assertEqual(asyncio.run(self._mishear("mishear-fixed", heard, f"age {said}")), "DOES_NOT_QUALIFY")

    async def _mishear(self, session_id: str, heard: int, correction: Optional[str]) -> Optional[str]:
        call, voice = self.flow(session_id), FakeVoice()
        answers = CASES["answers"]
        voice.play(await call.start("en"))
        voice.play(await call.transcript(CASES["sampleSentence"], "speech"))
        voice.play(await call.transcript(str(heard), "speech"))
        for fact in ("maritalStatus", "children", "landAcres", "monthlyIncome"):
            voice.play(await call.transcript(answers[fact], "speech"))
            # D86: with the misheard age her children look too old and are asked once; her repeat is kept.
            if voice.views[-1]["currentFact"] == fact:
                voice.play(await call.transcript(answers[fact], "speech"))
        before = len(voice.texts)
        voice.play(await call.transcript(answers["rationCard"], "speech"))
        self.assertEqual(voice.views[-1]["state"], "READBACK")
        self.assertTrue(any(str(heard) in text for text in voice.texts[before:]), "the read-back says the age it heard")
        if correction is not None:
            voice.play(await call.transcript(correction, "speech"))
        voice.play(await call.transcript(answers["readbackOk"], "speech"))
        await call.hang_up()
        return next((card["outcome"] for card in voice.views[-1]["results"] or [] if card["schemeId"] == MISHEAR_SCHEME), None)

    def test_two_silences_close_the_call(self) -> None:
        asyncio.run(self._two_silences())

    async def _two_silences(self) -> None:
        call, voice = self.flow("scripted-silence"), FakeVoice()
        voice.play(await call.start("hi"))
        voice.play(await call.silence())
        self.assertFalse(voice.ended)
        self.assertIn("call_silence_close", voice.play(await call.silence()))
        self.assertTrue(voice.ended)

    def test_engine_down_ends_with_the_cached_notice(self) -> None:
        asyncio.run(self._engine_down())

    async def _engine_down(self) -> None:
        call = self.flow("scripted-down")
        await call.start("te")
        call._post = TurnClient(f"http://127.0.0.1:{free_port()}/turn", TOKEN, 1.0).post  # noqa: SLF001 (simulates the engine dying mid-call)
        plan = await call.transcript("35", "speech")
        self.assertTrue(plan.end)
        self.assertEqual(plan.message, {"kind": "unavailable"})
        self.assertEqual([u.key for u in plan.utterances], ["call_service_down"])


if __name__ == "__main__":
    unittest.main()
