# Day-1 spike kit (D62)

Measures what decides whether Telugu goes on the call (`docs/finale-plan.md`, go/no-go table):
does Sarvam hear Telugu numbers right, and does Cartesia speak Telugu clearly and quickly.
Results go into `docs/spike-report.md`. Only **Sarvam and Cartesia** keys are needed: no LiveKit,
no turn service.

## Setup (once)

1. Copy `spike/.env.example` to `spike/.env` (git-ignored) and fill in your own keys and voice IDs.
2. Record each sentence of `docs/spike-report.md` §1 in your own voice as a WAV file named
   `spike/recordings/<id>.wav` (for example `spike/recordings/te-20.wav`). Any sentence you skip
   shows as "(no recording)". The folder is git-ignored.

Every script is standard-library Python 3.11-3.13. The agent's venv works:
`agent/.venv/Scripts/python` (Windows) or `agent/.venv/bin/python`. Run them from the repo root,
with Node installed (two columns come from the app's own TypeScript through `npm run`).

## The three scripts

| Command | What it prints | Writes |
|---|---|---|
| `python spike/sarvam_stt.py` | `id \| transcript \| confidence returned? \| language code \| latency ms \| Bharosa read`: one row per sentence | nothing: transcripts are shown on your screen only |
| `python spike/cartesia_tts.py` (or `--lang te`) | `lang \| line \| first audio ms \| total ms \| file \| clear / odd / wrong` for five phrase-bank lines (greeting, ask_age, a read-back line with 62, readback_prompt, goodbye) | `spike/out/<lang>/<line>.wav` (git-ignored), to listen to and rate |
| `agent/.venv/Scripts/python spike/livekit_check.py` | `Check \| Result`: the package version and the Sarvam and Cartesia options the agent uses, checked offline | nothing |

- **Bharosa read** is what the app's own rule-based extractor hears in the transcript
  (`npm run spike:read`). The spike copies no rule or word list into Python.
- To compare speech models, run `sarvam_stt.py` once with `SARVAM_STT_MODEL` empty (saaras:v3)
  and once with `SARVAM_STT_MODEL=saaras:v4`.
- A failed request shows only its HTTP status, never the reply body.
- Each table is Markdown: paste it straight into `docs/spike-report.md`.

## Tests

`python -m unittest discover -s spike/tests` (no keys, no network: HTTP and the extractor are fakes).
