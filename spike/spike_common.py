"""
@name spike_common.py
@functionality Shared spike plumbing: settings from spike/.env, the npm helpers, a multipart form body and a Markdown table. Standard library only.
@layer spike (measurement only; no rules, no scheme data)
@see spike/README.md, docs/spike-report.md, docs/decisions.md D62
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any, Callable, Mapping, Protocol

ROOT = Path(__file__).resolve().parents[1]
SPIKE = ROOT / "spike"
sys.path.insert(0, str(ROOT / "agent"))
from bharosa_call.config import parse_env  # noqa: E402  (one .env reader for agent and spike)

LANGS = ("te", "hi", "en")


class SpikeError(Exception):
    """A setting or tool the spike needs is missing; the message names it, never a value."""


class Response(Protocol):
    status: int

    def read(self, size: int = -1) -> bytes: ...


# (url, headers, body, timeout) -> response; replaced by a fake in the tests, so no test reaches a provider.
Opener = Callable[[str, Mapping[str, str], bytes, float], Response]


def urllib_opener(url: str, headers: Mapping[str, str], body: bytes, timeout: float) -> Response:
    import urllib.request

    request = urllib.request.Request(url, data=body, headers=dict(headers), method="POST")
    return urllib.request.urlopen(request, timeout=timeout)  # noqa: S310  (fixed https provider URLs only)


def load_settings(env_file: Path = SPIKE / ".env", environ: Mapping[str, str] = os.environ) -> dict[str, str]:
    """spike/.env first, then the environment for anything it leaves empty."""
    settings = parse_env(env_file.read_text(encoding="utf-8")) if env_file.exists() else {}
    for key, value in environ.items():
        if value and not settings.get(key):
            settings[key] = value
    return settings


def require(settings: Mapping[str, str], name: str) -> str:
    value = settings.get(name, "").strip()
    if not value:
        raise SpikeError(f"{name} is not set in spike/.env")
    return value


def run_npm(script: str, args: list[str], stdin: str = "") -> Any:
    """Runs one of the repo's npm scripts and parses the JSON it prints."""
    npm = shutil.which("npm")
    if npm is None:
        raise SpikeError("npm is not on PATH (run the spike from the repo with Node installed)")
    done = subprocess.run([npm, "run", "-s", script, "--", *args], input=stdin, capture_output=True, text=True, encoding="utf-8", cwd=ROOT, check=False)
    if done.returncode != 0:
        raise SpikeError(f"npm run {script} failed (exit {done.returncode})")
    return json.loads(done.stdout)


def multipart(fields: Mapping[str, str], file_field: str, file_name: str, file_bytes: bytes) -> tuple[bytes, str]:
    boundary = uuid.uuid4().hex
    parts: list[bytes] = []
    for name, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode("utf-8"))
    parts.append(
        f'--{boundary}\r\nContent-Disposition: form-data; name="{file_field}"; filename="{file_name}"\r\n'
        "Content-Type: audio/wav\r\n\r\n".encode("utf-8")
        + file_bytes
        + b"\r\n"
    )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


def table(headers: list[str], rows: list[list[str]]) -> str:
    """A Markdown table ready to paste into docs/spike-report.md; pipes inside cells are escaped."""
    def cells(values: list[str]) -> str:
        return "| " + " | ".join(v.replace("|", "\\|").replace("\n", " ") for v in values) + " |"

    return "\n".join([cells(headers), "|" + "---|" * len(headers), *(cells(r) for r in rows)])
