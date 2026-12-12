"""
@name test_timing.py
@functionality The call's timing numbers (D63): three fixed names, whole milliseconds, one line per turn and a p50/max line per call; the printed lines can hold nothing but those names and numbers.
@layer agent tests
@see agent/bharosa_call/timing.py, docs/voice-call.md (Timing), docs/decisions.md D63, edge.md N8
"""

from __future__ import annotations

import re
import unittest

from bharosa_call.timing import TIMING_NAMES, CallTimings, TurnClock, call_line, turn_line

# The whole line, nothing else: the fixed names, '=', digits or '-' (N8 as amended by D63).
TURN_LINE = re.compile(r"^timing turn stt_final_ms=(\d+|-) turn_ms=(\d+|-) tts_first_audio_ms=(\d+|-)$")
CALL_LINE = re.compile(r"^timing call turns=\d+( (stt_final_ms|turn_ms|tts_first_audio_ms) p50=(\d+|-) max=(\d+|-))+$")


class FakeClock:
    def __init__(self) -> None:
        self.t = 0.0

    def __call__(self) -> float:
        return self.t


class TurnClockTest(unittest.TestCase):
    def test_a_spoken_turn_gives_all_three_numbers(self) -> None:
        clock = FakeClock()
        turn = TurnClock(clock)
        turn.speech_ended()
        clock.t = 0.4
        turn.transcript_final()
        clock.t = 0.5
        turn.turn_answered(12)
        clock.t = 1.25
        self.assertEqual(turn.audio_started(), {"stt_final_ms": 400, "turn_ms": 12, "tts_first_audio_ms": 750})
        self.assertIsNone(turn.audio_started(), "one line per turn")

    def test_a_typed_turn_has_no_recognition_time(self) -> None:
        clock = FakeClock()
        turn = TurnClock(clock)
        turn.turn_answered(8)
        clock.t = 0.3
        self.assertEqual(turn.audio_started(), {"stt_final_ms": None, "turn_ms": 8, "tts_first_audio_ms": 300})

    def test_a_final_before_the_end_of_speech_counts_as_zero(self) -> None:
        clock = FakeClock()
        turn = TurnClock(clock)
        clock.t = 1.0
        turn.transcript_final()
        clock.t = 1.2
        turn.speech_ended()
        turn.turn_answered(5)
        values = turn.audio_started()
        assert values is not None
        self.assertEqual(values["stt_final_ms"], 0)

    def test_a_backdated_speech_end_is_used_when_given(self) -> None:
        clock = FakeClock()
        turn = TurnClock(clock)
        clock.t = 2.0
        turn.speech_ended(at=1.5)
        turn.transcript_final()
        turn.turn_answered(3)
        values = turn.audio_started()
        assert values is not None
        self.assertEqual(values["stt_final_ms"], 500)

    def test_a_reply_queued_behind_a_line_still_playing_has_no_first_audio_time(self) -> None:
        # Its audio starts whenever the old line ends; a later start must not be counted as its wait (D73).
        clock = FakeClock()
        turn = TurnClock(clock)
        self.assertEqual(turn.turn_answered(9, speaking=True), {"stt_final_ms": None, "turn_ms": 9, "tts_first_audio_ms": None})
        clock.t = 2.2
        self.assertIsNone(turn.audio_started(), "the later line is not this turn's first audio")

    def test_a_reply_while_listening_waits_for_its_audio(self) -> None:
        turn = TurnClock(FakeClock())
        self.assertIsNone(turn.turn_answered(9, speaking=False))
        self.assertIsNotNone(turn.audio_started())

    def test_audio_with_no_turn_reply_is_not_a_turn(self) -> None:
        self.assertIsNone(TurnClock(FakeClock()).audio_started())


class SummaryTest(unittest.TestCase):
    def test_the_call_summary_is_given_once(self) -> None:
        # She hangs up and LiveKit shuts the job down: both ask for it, one line is printed (D73).
        timings = CallTimings()
        timings.add({"stt_final_ms": None, "turn_ms": 4, "tts_first_audio_ms": 120})
        line = timings.summary_once()
        assert line is not None
        self.assertRegex(line, CALL_LINE)
        self.assertIsNone(timings.summary_once())


class LinesTest(unittest.TestCase):
    def test_turn_line_has_only_fixed_names_and_numbers(self) -> None:
        line = turn_line({"stt_final_ms": 400, "turn_ms": None, "tts_first_audio_ms": 750})
        self.assertEqual(line, "timing turn stt_final_ms=400 turn_ms=- tts_first_audio_ms=750")
        self.assertRegex(line, TURN_LINE)

    def test_call_line_gives_p50_and_max_per_name(self) -> None:
        timings = CallTimings()
        for stt, turn, audio in ((100, 10, 300), (300, 30, 900), (200, 20, 600)):
            timings.add({"stt_final_ms": stt, "turn_ms": turn, "tts_first_audio_ms": audio})
        timings.add({"stt_final_ms": None, "turn_ms": 40, "tts_first_audio_ms": 500})
        line = call_line(timings)
        self.assertEqual(
            line,
            "timing call turns=4 stt_final_ms p50=200 max=300 turn_ms p50=25 max=40 tts_first_audio_ms p50=550 max=900",
        )
        self.assertRegex(line, CALL_LINE)

    def test_an_empty_call_still_prints_a_safe_line(self) -> None:
        line = call_line(CallTimings())
        self.assertRegex(line, CALL_LINE)
        self.assertIn("turns=0", line)

    def test_names_are_fixed_and_values_must_be_whole_numbers(self) -> None:
        self.assertEqual(TIMING_NAMES, ("stt_final_ms", "turn_ms", "tts_first_audio_ms"))
        with self.assertRaises(ValueError):
            turn_line({"stt_final_ms": 1, "turn_ms": 2, "tts_first_audio_ms": 3, "transcript": 4})
        with self.assertRaises(ValueError):
            turn_line({"stt_final_ms": "hello", "turn_ms": 2, "tts_first_audio_ms": 3})  # type: ignore[dict-item]


if __name__ == "__main__":
    unittest.main()
