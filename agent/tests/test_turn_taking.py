"""
@name test_turn_taking.py
@functionality Her turn ends when she has finished (dynamic endpointing defaults) and Bharosa's own voice coming back is never an answer (echo guard).
@layer agent tests (stdlib unittest, no keys, no LiveKit)
@see docs/decisions.md D76
"""

from __future__ import annotations

import unittest

from bharosa_call.config import CALL_ENDPOINTING, AgentConfig
from bharosa_call.echo import ECHO_WINDOW_SECONDS, EchoGuard

TOKEN = "t" * 32
QUESTION = "How many children do you have, and how old is each?"


class EndpointingDefaultTest(unittest.TestCase):
    def test_no_setting_means_dynamic_endpointing_that_waits_for_her(self) -> None:
        cfg = AgentConfig.from_env({"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v"})
        self.assertEqual(cfg.endpointing_for("en"), {"mode": "dynamic", "min_delay": 0.9, "max_delay": 2.5})
        self.assertEqual(cfg.turn_handling_for("te")["endpointing"], CALL_ENDPOINTING)
        # LiveKit's fixed 0.5 s cut "1 ... 1 lakh" into two answers (10 Dec).
        self.assertGreater(CALL_ENDPOINTING["min_delay"], 0.5)

    def test_an_owner_setting_still_wins_for_its_language(self) -> None:
        cfg = AgentConfig.from_env({"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_TE": "v", "TE_MIN_ENDPOINTING": "1.2"})
        self.assertEqual(cfg.endpointing_for("te"), {"mode": "dynamic", "min_delay": 1.2, "max_delay": 2.5})
        self.assertEqual(cfg.endpointing_for("hi"), CALL_ENDPOINTING)


class EchoGuardTest(unittest.TestCase):
    def setUp(self) -> None:
        self.now = 100.0
        self.guard = EchoGuard(lambda: self.now)
        self.guard.spoke(QUESTION)

    def test_bharosas_own_words_heard_while_it_spoke_are_echo(self) -> None:
        # Screenshot 3: "Old Child" during "how old is each?".
        self.assertTrue(self.guard.is_echo("Old Child", started_while_speaking=True))
        self.assertTrue(self.guard.is_echo("how old is each", started_while_speaking=True))

    def test_any_new_word_is_her_answer(self) -> None:
        self.assertFalse(self.guard.is_echo("two children, 20 and 25", started_while_speaking=True))
        self.assertFalse(self.guard.is_echo("married", started_while_speaking=True))

    def test_words_said_after_bharosa_finished_are_always_hers(self) -> None:
        self.assertFalse(self.guard.is_echo("Old Child", started_while_speaking=False))

    def test_old_lines_and_empty_text_are_never_echo(self) -> None:
        self.assertFalse(self.guard.is_echo("  ", started_while_speaking=True))
        self.now += ECHO_WINDOW_SECONDS + 1
        self.assertFalse(self.guard.is_echo("Old Child", started_while_speaking=True))

    def test_works_for_telugu_and_hindi_script(self) -> None:
        self.guard.spoke("మీకు ఎంత మంది పిల్లలు ఉన్నారు?")
        self.assertTrue(self.guard.is_echo("పిల్లలు ఉన్నారు", started_while_speaking=True))
        self.assertFalse(self.guard.is_echo("ఇద్దరు పిల్లలు", started_while_speaking=True))


if __name__ == "__main__":
    unittest.main()
