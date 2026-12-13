"""
@name test_recogniser.py
@functionality The call's Sarvam recogniser is flushable, so LiveKit closes her sentence when she stops speaking instead of waiting until she hangs up; the owner's settings still reach it.
@layer agent tests
@see agent/bharosa_call/recogniser.py, docs/decisions.md D115
"""

from __future__ import annotations

import unittest

from livekit.plugins.sarvam.stt import _build_websocket_url

from bharosa_call.config import AgentConfig
from bharosa_call.recogniser import FlushedSarvamSTT, build_stt

BASE = {"TURN_TOKEN": "t" * 20, "CARTESIA_VOICE_EN": "v"}


class RecogniserTest(unittest.TestCase):
    def test_livekit_may_flush_it_at_her_end_of_speech(self) -> None:
        recogniser = build_stt(AgentConfig.from_env(BASE), "te", api_key="test-key")
        self.assertIsInstance(recogniser, FlushedSarvamSTT)
        # LiveKit asks for a flush only from an STT marked manual_flush (13 Dec: no final until hang-up).
        self.assertTrue(recogniser.capabilities.manual_flush)
        self.assertTrue(recogniser.capabilities.streaming)

    def test_the_flush_reaches_sarvam(self) -> None:
        recogniser = build_stt(AgentConfig.from_env(BASE), "te", api_key="test-key")
        self.assertTrue(recogniser._opts.flush_signal)
        self.assertIn("flush_signal=true", _build_websocket_url("wss://example.invalid/ws", recogniser._opts))

    def test_owner_settings_and_her_language_still_apply(self) -> None:
        cfg = AgentConfig.from_env({**BASE, "SARVAM_STT_MODEL": "saaras:v4", "SARVAM_STT_KEYTERMS": "widow, ration card", "SARVAM_STT_MODE": "transcribe"})
        recogniser = build_stt(cfg, "hi", api_key="test-key")
        self.assertEqual(recogniser._opts.model, "saaras:v4")
        self.assertEqual(recogniser._opts.mode, "transcribe")
        self.assertEqual(recogniser._opts.keyterms, ["widow", "ration card"])
        self.assertEqual(recogniser._opts.language, "hi-IN")


if __name__ == "__main__":
    unittest.main()
