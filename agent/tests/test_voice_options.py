"""
@name test_voice_options.py
@functionality Voice pace and the thinking sound are settings whose empty values keep today's behaviour; bad values refuse to start with the setting's name (D91, D114).
@layer agent tests
@see agent/bharosa_call/config.py, docs/decisions.md D91, D114
"""

from __future__ import annotations

import unittest

from bharosa_call.config import AgentConfig, ConfigError

BASE = {"TURN_TOKEN": "t" * 20, "CARTESIA_VOICE_EN": "v"}


class VoiceOptionsTest(unittest.TestCase):
    def test_empty_settings_keep_todays_voices(self) -> None:
        cfg = AgentConfig.from_env(BASE)
        self.assertIsNone(cfg.cartesia_speed)
        self.assertEqual(cfg.sarvam_pace, 1.0)
        self.assertFalse(cfg.thinking_sound)

    def test_set_values_are_read(self) -> None:
        cfg = AgentConfig.from_env({**BASE, "CARTESIA_SPEED": " 0.9 ", "SARVAM_TTS_PACE": "0.85", "THINKING_SOUND": "TRUE"})
        self.assertEqual(cfg.cartesia_speed, 0.9)
        self.assertEqual(cfg.sarvam_pace, 0.85)
        self.assertTrue(cfg.thinking_sound)
        self.assertEqual(AgentConfig.from_env({**BASE, "CARTESIA_MODEL": "sonic-2", "CARTESIA_SPEED": "slow"}).cartesia_speed, "slow")

    def test_sonic_3_takes_only_a_number_in_range(self) -> None:
        # The default model is sonic-3; a name there failed every call at its first line (D114).
        self.assertEqual(AgentConfig.from_env({**BASE, "CARTESIA_SPEED": "1.0"}).cartesia_speed, 1.0)
        for value in ("normal", "slow", "0.5", "2.5", "quick"):
            with self.assertRaises(ConfigError) as caught:
                AgentConfig.from_env({**BASE, "CARTESIA_SPEED": value})
            self.assertIn("CARTESIA_SPEED", str(caught.exception))

    def test_bad_values_name_the_setting(self) -> None:
        for env, name in (({"CARTESIA_SPEED": "quick"}, "CARTESIA_SPEED"), ({"SARVAM_TTS_PACE": "0"}, "SARVAM_TTS_PACE"), ({"SARVAM_TTS_PACE": "abc"}, "SARVAM_TTS_PACE"), ({"THINKING_SOUND": "maybe"}, "THINKING_SOUND")):
            with self.assertRaises(ConfigError) as caught:
                AgentConfig.from_env({**BASE, **env})
            self.assertIn(name, str(caught.exception))


if __name__ == "__main__":
    unittest.main()
