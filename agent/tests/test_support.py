"""
@name test_support.py
@functionality Settings, caps, clips and the /turn client: missing token or voices refuse to start, timers fire once, odd clip names are never opened, failures become TurnUnavailable.
@layer agent tests
@see docs/voice-call.md (Keys, Agent behaviour), docs/clips.md, docs/decisions.md D51, D61, edge.md N12
"""

from __future__ import annotations

import asyncio
import socket
import tempfile
import unittest
import wave
from pathlib import Path

from bharosa_call.caps import OneShotTimer, TtsBudget, silence_counts
from bharosa_call.clips import read_clip
from bharosa_call.config import CALL_ENDPOINTING, DEFAULT_CLIPS_DIR, AgentConfig, ConfigError, parse_env, startup_problem
from bharosa_call.turn_client import TurnClient, TurnUnavailable, check_reply

TOKEN = "t" * 16


class ConfigTest(unittest.TestCase):
    def test_refuses_short_token_and_no_voices(self) -> None:
        with self.assertRaises(ConfigError):
            AgentConfig.from_env({"TURN_TOKEN": "short", "CARTESIA_VOICE_TE": "v"})
        with self.assertRaises(ConfigError):
            AgentConfig.from_env({"TURN_TOKEN": TOKEN})

    def test_recogniser_listens_in_the_call_language(self) -> None:
        cfg = AgentConfig.from_env({"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_TE": "own-te"})
        self.assertEqual([cfg.stt_language_for(lang) for lang in ("te", "hi", "en")], ["te-IN", "hi-IN", "en-IN"])
        for written in ("unknown", "te-IN"):
            fixed = AgentConfig.from_env({"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_TE": "own-te", "SARVAM_STT_LANGUAGE": written})
            self.assertEqual(fixed.stt_language_for("hi"), written)

    def test_defaults_and_voice_fallback(self) -> None:
        cfg = AgentConfig.from_env({"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_HI": "own-hi"})
        # D100: the recogniser listens in the call's language unless the owner sets another value.
        self.assertEqual((cfg.stt_model, cfg.stt_mode, cfg.stt_language), ("saaras:v3", "codemix", "call"))
        self.assertEqual((cfg.cartesia_model, cfg.sarvam_tts_model), ("sonic-3.6-2026-08-27", "bulbul:v3"))
        self.assertEqual((cfg.max_call_seconds, cfg.max_tts_chars, cfg.silence_seconds), (360, 6000, 8))
        self.assertEqual(cfg.default_lang, "te")
        self.assertEqual(cfg.voice_for("te"), "own-hi")
        self.assertEqual(cfg.clips_dir, DEFAULT_CLIPS_DIR)
        self.assertEqual(DEFAULT_CLIPS_DIR.parts[-2:], ("public", "clips"))

    def test_bad_numbers_fall_back_and_keyterms_split(self) -> None:
        cfg = AgentConfig.from_env({
            "TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v", "MAX_CALL_SECONDS": "abc",
            "SILENCE_SECONDS": "1", "SARVAM_STT_KEYTERMS": "Aasara, , ration card", "CALL_DEFAULT_LANG": "fr",
            "SARVAM_STT_MODEL": "saaras:v4",
        })
        self.assertEqual((cfg.max_call_seconds, cfg.silence_seconds, cfg.default_lang), (360, 8, "te"))
        self.assertEqual(cfg.stt_keyterms, ("Aasara", "ration card"))

    def test_keyterms_need_the_model_that_accepts_them(self) -> None:
        # Sarvam's plugin raises ValueError for keyterms with any model but saaras:v4 (checked 8 Dec, plugin 1.9.1).
        base = {"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v", "SARVAM_STT_KEYTERMS": "Aasara"}
        with self.assertRaises(ConfigError) as caught:
            AgentConfig.from_env({**base, "SARVAM_STT_MODEL": "saaras:v3"})
        self.assertIn("SARVAM_STT_KEYTERMS", str(caught.exception))
        self.assertNotIn("Aasara", str(caught.exception))
        self.assertEqual(AgentConfig.from_env({**base, "SARVAM_STT_MODEL": "saaras:v4"}).stt_keyterms, ("Aasara",))

    def test_startup_problem_names_the_first_missing_setting_and_never_a_value(self) -> None:
        full = {
            "LIVEKIT_URL": "wss://example.invalid", "LIVEKIT_API_KEY": "key-value", "LIVEKIT_API_SECRET": "secret-value",
            "SARVAM_API_KEY": "sarvam-value", "CARTESIA_API_KEY": "cartesia-value", "TURN_TOKEN": TOKEN, "CARTESIA_VOICE_HI": "own",
        }
        self.assertIsNone(startup_problem(full))
        self.assertIn("LIVEKIT_URL", startup_problem({}) or "")
        missing_key = startup_problem({**full, "CARTESIA_API_KEY": " "}) or ""
        self.assertIn("CARTESIA_API_KEY", missing_key)
        self.assertIn("TURN_TOKEN", startup_problem({**full, "TURN_TOKEN": "x"}) or "")
        for problem in (startup_problem({}), missing_key):
            assert problem is not None
            self.assertNotIn("\n", problem)
            for value in full.values():
                self.assertNotIn(value, problem)

    def test_endpointing_is_per_language_and_empty_means_the_call_defaults(self) -> None:
        cfg = AgentConfig.from_env({
            "TURN_TOKEN": TOKEN, "CARTESIA_VOICE_TE": "v",
            "TE_MIN_ENDPOINTING": "0.8", "TE_MAX_ENDPOINTING": "4", "HI_MIN_ENDPOINTING": "abc", "EN_MAX_ENDPOINTING": "-1",
        })
        self.assertEqual(cfg.endpointing_for("te"), {**CALL_ENDPOINTING, "min_delay": 0.8, "max_delay": 4.0})
        self.assertEqual(cfg.endpointing_for("hi"), CALL_ENDPOINTING)
        self.assertEqual(cfg.endpointing_for("en"), CALL_ENDPOINTING)
        self.assertEqual(cfg.endpointing_for("xx"), CALL_ENDPOINTING)

    def test_recording_is_off_unless_the_owner_turns_it_on(self) -> None:
        # The owner's switch (D74): a fresh clone records nothing.
        base = {"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v"}
        self.assertFalse(AgentConfig.from_env(base).record_calls)
        self.assertTrue(AgentConfig.from_env({**base, "RECORD_CALLS": " TRUE "}).record_calls)
        self.assertFalse(AgentConfig.from_env({**base, "RECORD_CALLS": "false"}).record_calls)
        with self.assertRaises(ConfigError):
            AgentConfig.from_env({**base, "RECORD_CALLS": "maybe"})

    def test_interruption_mode_is_adaptive_unless_set(self) -> None:
        base = {"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v"}
        self.assertEqual(AgentConfig.from_env(base).turn_handling_for("en"), {"interruption": {"mode": "adaptive"}, "endpointing": CALL_ENDPOINTING})
        vad = AgentConfig.from_env({**base, "INTERRUPTION_MODE": "vad", "EN_MIN_ENDPOINTING": "0.6"})
        self.assertEqual(vad.turn_handling_for("en"), {"interruption": {"mode": "vad"}, "endpointing": {**CALL_ENDPOINTING, "min_delay": 0.6}})
        self.assertEqual(AgentConfig.from_env({**base, "INTERRUPTION_MODE": "auto"}).turn_handling_for("en"), {"endpointing": CALL_ENDPOINTING})
        with self.assertRaises(ConfigError):
            AgentConfig.from_env({**base, "INTERRUPTION_MODE": "loud"})

    def test_sarvam_prompt_is_optional(self) -> None:
        base = {"TURN_TOKEN": TOKEN, "CARTESIA_VOICE_EN": "v"}
        self.assertIsNone(AgentConfig.from_env(base).stt_prompt)
        self.assertEqual(AgentConfig.from_env({**base, "SARVAM_STT_PROMPT": " te-IN, hi-IN, en-IN "}).stt_prompt, "te-IN, hi-IN, en-IN")

    def test_parse_env(self) -> None:
        self.assertEqual(parse_env("# c\nA=1\nB='two'\n\nbad\nC=\"3\"\n"), {"A": "1", "B": "two", "C": "3"})


class CapsTest(unittest.TestCase):
    def test_budget_stops_at_cap(self) -> None:
        budget = TtsBudget(10)
        self.assertEqual([budget.take(4), budget.take(6), budget.take(1)], [True, True, False])

    def test_timer_fires_once_and_disarm_stops_it(self) -> None:
        fired: list[int] = []

        async def bump() -> None:
            fired.append(1)

        async def go() -> None:
            timer = OneShotTimer(0.02, bump)
            timer.arm()
            self.assertTrue(timer.armed)
            await asyncio.sleep(0.06)
            self.assertFalse(timer.armed)
            timer.arm()
            timer.disarm()
            await asyncio.sleep(0.04)

        asyncio.run(go())
        self.assertEqual(fired, [1])

    def test_agent_never_logs_at_debug(self) -> None:
        # LiveKit's DEBUG lines carry the spoken text, so her values would reach the log (D70, N8).
        from bharosa_call.config import AGENT_LOG_LEVEL

        self.assertEqual(AGENT_LOG_LEVEL, "INFO")

    def test_silence_counts_only_while_listening_to_a_caller_with_a_microphone(self) -> None:
        # A caller typing with no microphone is never closed by two silences (D68).
        self.assertTrue(silence_counts("listening", ended=False, caller_has_mic=True))
        self.assertFalse(silence_counts("listening", ended=False, caller_has_mic=False))
        self.assertFalse(silence_counts("speaking", ended=False, caller_has_mic=True))
        self.assertFalse(silence_counts("listening", ended=True, caller_has_mic=True))


def write_wav(path: Path, width: int, frames: int, channels: int = 1) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(channels)
        wav.setsampwidth(width)
        wav.setframerate(16000)
        wav.writeframes(b"\x00" * width * frames * channels)


class ClipsTest(unittest.TestCase):
    def test_reads_pcm_in_20ms_chunks(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            write_wav(Path(tmp) / "te" / "greeting.wav", 2, 16000)
            clip = read_clip(Path(tmp), "te/greeting.wav")
            assert clip is not None
            self.assertEqual(len(clip.chunks), 50)
            self.assertEqual(clip.samples_per_channel(clip.chunks[0]), 320)

    def test_stereo_is_refused(self) -> None:
        # LiveKit's room output is mono and pushes a frame's bytes as they are; a stereo clip would play garbled.
        with tempfile.TemporaryDirectory() as tmp:
            write_wav(Path(tmp) / "te" / "stereo.wav", 2, 1600, channels=2)
            self.assertIsNone(read_clip(Path(tmp), "te/stereo.wav"))

    def test_odd_names_missing_files_and_8bit_are_refused(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            write_wav(Path(tmp) / "te" / "eight.wav", 1, 100)
            for name in (None, "../secret.wav", "te/greeting.mp3", "xx/a.wav", "te/missing.wav", "te/eight.wav"):
                self.assertIsNone(read_clip(Path(tmp), name), name)


class TurnClientTest(unittest.TestCase):
    def test_check_reply_rejects_bad_shapes(self) -> None:
        good = {"sessionId": "s", "state": "X", "lines": [], "view": {}, "notice": None, "end": False}
        self.assertIs(check_reply(good), good)
        for bad in (None, [], {**good, "lines": "x"}, {**good, "end": "no"}, {k: v for k, v in good.items() if k != "view"}):
            with self.assertRaises(TurnUnavailable):
                check_reply(bad)

    def test_a_slow_turn_service_does_not_block_the_event_loop(self) -> None:
        # The agent hears, times and hangs up on the same loop; a blocking /turn call would freeze all of it.
        import http.server
        import threading
        import time

        class Slow(http.server.BaseHTTPRequestHandler):
            def do_POST(self) -> None:  # noqa: N802  (the stdlib's method name)
                self.rfile.read(int(self.headers["Content-Length"]))
                time.sleep(0.3)
                body = b'{"sessionId": "s", "state": "X", "lines": [], "view": {}, "notice": null, "end": false}'
                self.send_response(200)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, *args: object) -> None:
                return

        server = http.server.HTTPServer(("127.0.0.1", 0), Slow)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        client = TurnClient(f"http://127.0.0.1:{server.server_address[1]}/turn", TOKEN, 2.0)

        async def go() -> int:
            ticks = 0

            async def tick() -> None:
                nonlocal ticks
                while True:
                    await asyncio.sleep(0.02)
                    ticks += 1

            ticker = asyncio.get_running_loop().create_task(tick())
            await client.post({"x": 1})
            ticker.cancel()
            return ticks

        try:
            self.assertGreaterEqual(asyncio.run(go()), 5)
        finally:
            server.shutdown()

    def test_down_service_is_unavailable(self) -> None:
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        with self.assertRaises(TurnUnavailable):
            asyncio.run(TurnClient(f"http://127.0.0.1:{port}/turn", TOKEN, 1.0).post({"x": 1}))


if __name__ == "__main__":
    unittest.main()
