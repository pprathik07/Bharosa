"""
@name test_spike.py
@functionality The spike scripts with fake HTTP and a fake extractor: the right request goes out, each row says what came back, failures show only a status, nothing she said is written to a file, and settings are named when missing.
@layer spike tests
@see spike/sarvam_stt.py, spike/cartesia_tts.py, spike/spike_common.py, docs/decisions.md D62
"""

from __future__ import annotations

import io
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from typing import Any, Mapping

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import cartesia_tts  # noqa: E402
import sarvam_stt  # noqa: E402
from spike_common import SpikeError, load_settings, multipart, require, table  # noqa: E402


class FakeResponse(io.BytesIO):
    status = 200


class FakeOpener:
    """Records each request and answers with a fixed body, or raises the given error."""

    def __init__(self, body: bytes = b"", error: Exception | None = None) -> None:
        self.body = body
        self.error = error
        self.calls: list[tuple[str, dict[str, str], bytes]] = []

    def __call__(self, url: str, headers: Mapping[str, str], body: bytes, timeout: float) -> FakeResponse:
        self.calls.append((url, dict(headers), body))
        if self.error is not None:
            raise self.error
        return FakeResponse(self.body)


SETTINGS = {"SARVAM_API_KEY": "sarvam-secret", "CARTESIA_API_KEY": "cartesia-secret", "CARTESIA_VOICE_TE": "own-te"}


class CommonTest(unittest.TestCase):
    def test_require_names_the_setting_and_never_a_value(self) -> None:
        with self.assertRaises(SpikeError) as caught:
            require({"OTHER": "x"}, "SARVAM_API_KEY")
        self.assertIn("SARVAM_API_KEY", str(caught.exception))

    def test_settings_file_wins_and_the_environment_fills_gaps(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            env_file = Path(tmp) / ".env"
            env_file.write_text("SARVAM_API_KEY=from-file\nCARTESIA_API_KEY=\n", encoding="utf-8")
            settings = load_settings(env_file, {"SARVAM_API_KEY": "from-env", "CARTESIA_API_KEY": "env-key"})
        self.assertEqual((settings["SARVAM_API_KEY"], settings["CARTESIA_API_KEY"]), ("from-file", "env-key"))

    def test_multipart_carries_every_field_and_the_file(self) -> None:
        body, content_type = multipart({"model": "saaras:v4"}, "file", "audio.wav", b"RIFF")
        boundary = content_type.split("boundary=")[1]
        self.assertIn(b'name="model"\r\n\r\nsaaras:v4', body)
        self.assertIn(b'filename="audio.wav"', body)
        self.assertTrue(body.endswith(f"--{boundary}--\r\n".encode()))

    def test_table_escapes_pipes(self) -> None:
        self.assertEqual(table(["a"], [["x|y"]]).splitlines()[2], "| x\\|y |")


class SarvamTest(unittest.TestCase):
    def run_spike(self, opener: FakeOpener, recorded: tuple[str, ...]) -> tuple[str, list[Any], Path]:
        reads: list[Any] = []

        def reader(script: str, args: list[str], stdin: str) -> Any:
            reads.append(json.loads(stdin))
            return {item["id"]: {"age": 60} for item in reads[-1]}

        tmp = Path(tempfile.mkdtemp())
        for sentence_id in recorded:
            (tmp / f"{sentence_id}.wav").write_bytes(b"RIFF-fake")
        return sarvam_stt.run(SETTINGS, tmp, opener, reader), reads, tmp

    def test_sends_the_plugin_fields_and_prints_one_row_per_sentence(self) -> None:
        opener = FakeOpener(json.dumps({"transcript": "నా వయసు అరవై", "language_code": "te-IN", "language_probability": 0.9}).encode())
        out, reads, _ = self.run_spike(opener, ("te-60",))
        url, headers, body = opener.calls[0]
        self.assertEqual(url, "https://api.sarvam.ai/speech-to-text")
        self.assertEqual(headers["api-subscription-key"], "sarvam-secret")
        for field in (b"saaras:v3", b"codemix", b"unknown"):
            self.assertIn(field, body)
        self.assertEqual(reads, [[{"id": "te-60", "text": "నా వయసు అరవై", "lang": "te"}]])
        te60 = next(line for line in out.splitlines() if line.startswith("| te-60 "))
        self.assertIn("yes (language_probability)", te60)
        self.assertIn("age=60", te60)
        self.assertEqual(sum(1 for line in out.splitlines() if "(no recording)" in line), len(sarvam_stt.SENTENCE_IDS) - 1)

    def test_model_is_a_setting(self) -> None:
        opener = FakeOpener(json.dumps({"transcript": ""}).encode())
        sarvam_stt.transcribe(b"x", {**SETTINGS, "SARVAM_STT_MODEL": "saaras:v4"}, opener)
        self.assertIn(b"saaras:v4", opener.calls[0][2])

    def test_a_failure_shows_only_the_status(self) -> None:
        error = urllib.error.HTTPError("https://api.sarvam.ai/speech-to-text", 429, "echo of the request", {}, io.BytesIO(b"secret body"))  # type: ignore[arg-type]
        out, reads, _ = self.run_spike(FakeOpener(error=error), ("hi-20",))
        self.assertIn("(failed: HTTP 429)", out)
        self.assertNotIn("echo", out)
        self.assertNotIn("secret", out)
        self.assertEqual(reads, [])

    def test_nothing_she_said_is_written_to_a_file(self) -> None:
        opener = FakeOpener(json.dumps({"transcript": "private words"}).encode())
        _, _, folder = self.run_spike(opener, ("en-indian",))
        self.assertEqual(sorted(p.name for p in folder.iterdir()), ["en-indian.wav"])


class CartesiaTest(unittest.TestCase):
    LINES = [{"key": "greeting", "text": "Hello"}, {"key": "ask_age", "text": "How old are you?"}]

    def test_speaks_each_line_with_the_owners_voice_and_saves_the_audio(self) -> None:
        opener = FakeOpener(b"RIFF" + b"\x00" * 5000)
        with tempfile.TemporaryDirectory() as tmp:
            out = cartesia_tts.run(SETTINGS, ["te", "hi"], Path(tmp), opener, lambda lang: self.LINES)
            saved = sorted(p.relative_to(tmp).as_posix() for p in Path(tmp).rglob("*.wav"))
        self.assertEqual(saved, ["te/ask_age.wav", "te/greeting.wav"])
        url, headers, body = opener.calls[0]
        request = json.loads(body)
        self.assertEqual(url, "https://api.cartesia.ai/tts/bytes")
        self.assertEqual((headers["X-API-Key"], headers["Cartesia-Version"]), ("cartesia-secret", "2025-04-16"))
        self.assertEqual((request["model_id"], request["voice"], request["language"]), ("sonic-3.6-2026-08-27", {"mode": "id", "id": "own-te"}, "te"))
        self.assertIn("(no CARTESIA_VOICE_HI in spike/.env)", out)
        self.assertEqual(len(opener.calls), 2)

    def test_lang_argument(self) -> None:
        self.assertEqual(cartesia_tts.chosen_langs([]), ["te", "hi", "en"])
        self.assertEqual(cartesia_tts.chosen_langs(["--lang", "hi"]), ["hi"])
        with self.assertRaises(SpikeError):
            cartesia_tts.chosen_langs(["--lang", "kn"])


if __name__ == "__main__":
    unittest.main()
