"""
@name clips.py
@functionality Finds an approved clip file named by /turn and reads it as 16-bit PCM in 20 ms chunks; anything else means "use the voice instead".
@layer agent (speech adapter only)
@see docs/clips.md, docs/decisions.md D48, D61
"""

from __future__ import annotations

import re
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

# Same shape the manifest allows; nothing else is ever opened (no path tricks from a reply).
CLIP_NAME = re.compile(r"^(te|hi|en)/[a-z_]+\.wav$")
CHUNK_MS = 20


@dataclass(frozen=True)
class PcmClip:
    sample_rate: int
    channels: int
    chunks: list[bytes]

    def samples_per_channel(self, chunk: bytes) -> int:
        return len(chunk) // (2 * self.channels)


def read_clip(clips_dir: Path, name: Optional[str]) -> Optional[PcmClip]:
    """None when there is no clip, the name is odd, the file is missing or it is not mono 16-bit PCM WAV."""
    if name is None or not CLIP_NAME.match(name):
        return None
    path = clips_dir / name
    try:
        with wave.open(str(path), "rb") as wav:
            # LiveKit's room output is mono and takes a frame's bytes as they are: stereo would play garbled.
            if wav.getsampwidth() != 2 or wav.getnchannels() != 1:
                return None
            rate, channels = wav.getframerate(), wav.getnchannels()
            frames_per_chunk = max(1, rate * CHUNK_MS // 1000)
            chunks: list[bytes] = []
            while True:
                data = wav.readframes(frames_per_chunk)
                if not data:
                    break
                chunks.append(data)
    except (OSError, wave.Error, EOFError):
        return None
    return PcmClip(sample_rate=rate, channels=channels, chunks=chunks) if chunks else None
