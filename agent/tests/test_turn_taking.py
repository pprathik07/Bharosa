"""
@name test_turn_taking.py
@functionality Her turn ends when she has finished (dynamic endpointing defaults) and Bharosa's own voice coming back is never an answer (echo guard).
@layer agent tests (stdlib unittest, no keys, no LiveKit)
@see docs/decisions.md D76, D104
"""

from __future__ import annotations

import unittest

from bharosa_call.config import CALL_ENDPOINTING, AgentConfig
from bharosa_call.echo import ECHO_TAIL_SECONDS, ECHO_WINDOW_SECONDS, EchoGuard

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


class EchoGuardPlayoutTest(unittest.TestCase):
    """D104: only words Bharosa has actually played, and only until shortly after, can be echo."""

    PROMPT = "If something is wrong, say its name and the right value. If it is all right, say go ahead."

    def setUp(self) -> None:
        self.now = 100.0
        self.guard = EchoGuard(lambda: self.now)

    def test_a_queued_line_that_has_not_played_is_not_echo(self) -> None:
        started = False
        self.guard.spoke(self.PROMPT, started=lambda: started)
        self.assertFalse(self.guard.is_echo("go ahead", started_while_speaking=True))
        started = True
        self.assertTrue(self.guard.is_echo("go ahead", started_while_speaking=True))

    def test_a_line_finished_a_while_ago_is_not_echo(self) -> None:
        line = self.guard.spoke(self.PROMPT)
        line.finish()
        self.now += ECHO_TAIL_SECONDS / 2
        self.assertTrue(self.guard.is_echo("go ahead", started_while_speaking=True))
        self.now += ECHO_TAIL_SECONDS
        self.assertFalse(self.guard.is_echo("go ahead", started_while_speaking=True))

    def test_the_owners_call_her_go_ahead_during_the_sorry_line_is_hers(self) -> None:
        # 02:26: the previous prompt finished 4 s ago, "sorry" is playing, the new prompt waits its turn.
        old_prompt = self.guard.spoke(self.PROMPT)
        old_prompt.finish()
        self.now += 4
        self.guard.spoke("Sorry, I didn't understand that. Please say it another way.")
        self.guard.spoke(self.PROMPT, started=lambda: False)
        self.assertFalse(self.guard.is_echo("go ahead", started_while_speaking=True))
        self.assertTrue(self.guard.is_echo("say it another way", started_while_speaking=True))


class EchoGuardTurnStartTest(unittest.TestCase):
    """D121: echo is judged as of when her turn began, since the turn reaches the guard only after endpointing."""

    PROMPT = "How many acres of land do you own? Say zero if none."

    def setUp(self) -> None:
        self.now = 100.0
        self.guard = EchoGuard(lambda: self.now)

    def test_echo_of_a_line_end_is_dropped_when_the_turn_completes_late(self) -> None:
        line = self.guard.spoke(self.PROMPT)
        began = self.now  # her "turn" (the echo) began while the line played
        self.now += 0.5
        line.finish()
        self.now += 2.5  # endpointing delay plus the final transcript
        self.assertFalse(self.guard.is_echo("say zero if none", started_while_speaking=True))
        self.assertTrue(self.guard.is_echo("say zero if none", started_while_speaking=True, began_at=began))

    def test_a_line_finished_well_before_she_began_is_still_hers(self) -> None:
        line = self.guard.spoke(self.PROMPT)
        line.finish()
        self.now += ECHO_TAIL_SECONDS + 1
        self.assertFalse(self.guard.is_echo("zero", started_while_speaking=True, began_at=self.now))

    def test_a_line_not_yet_played_is_never_echo(self) -> None:
        self.guard.spoke(self.PROMPT, started=lambda: False)
        self.assertFalse(self.guard.is_echo("zero", started_while_speaking=True, began_at=self.now))

    def test_a_line_that_starts_during_her_turn_counts(self) -> None:
        began = self.now
        self.now += 1
        self.guard.spoke(self.PROMPT)
        self.assertTrue(self.guard.is_echo("zero if none", started_while_speaking=True, began_at=began))
