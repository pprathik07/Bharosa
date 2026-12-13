# Architecture

## Goals

1. **Trust:** eligibility is decided by deterministic code that can be tested and audited (N1).
2. **Runs anywhere:** a fresh clone starts with no keys, no backend and no network (N10).
3. **Swappable edges:** speech, SMS and extraction sit behind interfaces, so a call over the
   browser (and later a phone line) replaces a browser adapter without touching the core.
4. **Data, not code:** a new scheme, language or state is a JSON / phrase-bank change.
5. **One engine:** the web app and the call run the same TypeScript reducer and rules (D46).

## System view (finale build)

```
                         ┌──────────────── no key needed ────────────────┐
  Browser (web app)      │  src/app  ──events──►  src/conversation (pure)  │
  mic / typing / chips   │     ▲  effects ◄────────  │        │           │
                         │     │                     ▼        ▼           │
                         │  adapters             domain   extraction       │
                         └─────┼──────────────────────────────────────────┘
                               │ optional, key-gated (dev server only)
                               ├──► server/apiPlugin.ts  /api/extract  /api/tts  /api/livekit/token
                               │
  Call over the browser  ──────┘ /call page (livekit-client) ◄── data "bharosa.view" ──┐
  (LiveKit room, WebRTC)                         audio ▲▼                                 │
                                       agent/ (Python, LiveKit Agents)                    │
                                       Sarvam STT ─► text ─► POST /turn ─► lines ─► Cartesia TTS
                                                               │                          or approved clip
                                                               ▼
                                       server/turn/ (Node) ── src/conversation + src/domain
                                       memory-only sessions, 127.0.0.1, TURN_TOKEN
```

The agent is a **speech adapter**: audio in, text out to `/turn`, lines back, audio out. It has no
LLM, no rules and no scheme data (D46, D49). Everything she hears comes from the phrase bank
through the reducer (N6).

## Layers inside `src/`

```
┌─────────────────────────────────────────────────────────────┐
│  UI  (src/app)            React components, hooks, /call      │
│  renders state, forwards user input, executes effects        │
└───────────────┬─────────────────────────────────────────────┘
                │ events in / state + effects out
┌───────────────▼─────────────────────────────────────────────┐
│  CONVERSATION  (src/conversation)                            │
│  pure reducer: (state, event) -> { state, effects }          │
│  handlers per stage, answer parsing, phrase lookup,          │
│  call contract (zod), clip manifest (zod)                    │
└──────┬─────────────────────┬────────────────────────────────┘
       │                     │
┌──────▼──────────┐   ┌──────▼───────────────────────────────┐
│ DOMAIN          │   │ EXTRACTION (src/extraction)          │
│ (src/domain)    │   │ free speech -> facts "heard"         │
│ facts, rules,   │   │ lexicons, numbers, attribution       │
│ schemes, types  │   └──────────────────────────────────────┘
│ PURE. no I/O.   │
└─────────────────┘

PORTS (interfaces in src/ports, implementations in src/adapters)
  SpeechInput   SpeechOutput   SmsSender   Logger

DATA   data/schemes/*.json   data/lexicon/*.json   src/i18n/*.ts   public/clips/
```

## Dependency rule (enforced by lint + `tests/architecture.test.ts`)

Arrows mean "may import". The single source is `tests/layers.json`.

| Layer | May import | Must NOT import |
|---|---|---|
| `domain` | nothing (only `zod` and its own files) | everything else, React, DOM, `window`, `fetch` |
| `extraction` | `domain` | `conversation`, `app`, `adapters` |
| `conversation` | `domain`, `extraction`, `ports`, `i18n` | `app`, `adapters`, React, DOM |
| `ports` | `domain` types | everything else |
| `adapters` | `ports`, `domain` types | `conversation`, `app` |
| `i18n` | `domain` types | everything else |
| `testcases` | everything above except `app`, `testpage`; data | DOM |
| `testpage` | like `app` minus `app` | — |
| `app` | everything above | — (it is the composition root) |

Outside `src/` (checked by the same test, `outsideSrc` in `tests/layers.json`):

| Code | May import from `src/` | Never |
|---|---|---|
| `server/turn/` (turn service) | `domain`, `extraction`, `conversation`, `i18n`, `ports`; data JSON | `app`, `adapters`, `testpage`, React, DOM |
| `scripts/` (clips, eval, scan) | `domain`, `extraction`, `conversation`, `i18n`, `testcases`; data | `app`, `adapters`, React |
| `agent/` (Python) | nothing: it talks to `/turn` over HTTP | scheme IDs, rule thresholds, `data/schemes`, any LLM (repo test `tests/agentPurity.test.ts`) |

`app` is the only place in the browser that constructs adapters. `server/turn/` is the only place
on the call path that constructs a `MachineContext`. The conversation layer never knows whether
input came from a microphone, a keyboard, a LiveKit call or a test.

## Ports and adapters

| Port (interface) | Adapters | Later |
|---|---|---|
| `SpeechInput` | `WebSpeechInput`, `TypedInput`, `SimulatedInput`; on the call: Sarvam STT in `agent/` | phone-line audio (licensed Indian telephony provider) |
| `SpeechOutput` | `WebSpeechOutput`, `TextOnlyOutput`, `CloudSpeechOutput` (D39), `ClipSpeechOutput` (D48); on the call: Cartesia TTS or clips in `agent/` | phone-line TTS |
| `SmsSender` | `SmsPreviewSender` (renders a preview, sends nothing) | real SMS after DLT registration |
| `Extractor` | `RuleBasedExtractor`; `ModelExtractor` (optional, D36, web only) | — |
| `Logger` | `MemoryLogger`; turn service prints `LogEvent` JSON lines | structured log sink |

## The effects pattern (why the machine is pure)

The reducer never speaks, renders or logs. It returns **effects**. The web hook runs them through
the ports; the turn service turns the same effects into a `/turn` response (`lines`, `view`). Tests
feed events in and assert on effects, with no browser and no network.

## Call stages (DoD 4)

```
CONNECT ─► GREETING (call: disclosure line first) ─► DESCRIBE ─► CONFIRM_FACT ×N
        ─► READBACK ─► RESULTS ─► FOLLOW_UP (ask_missing, once per fact) ─► CLARIFY
        ─► SMS_OFFER ─► SMS_PREVIEW ─► CLOSED
any stage: opt-out → CLOSED · low confidence ×2 → typing + helpline
call only: silence → NO_REPLY (re-prompt; 2nd → polite close) · time cap → time-up line → CLOSED
```

`FOLLOW_UP` is the existing `ask_missing` loop through `CONFIRM_FACT` (D18). `CLARIFY` is intent
handling in `SMS_OFFER` (D56). Details: `docs/conversation-flow.md`, `docs/readback-spec.md`,
`docs/voice-call.md`.

## Failure domains

Each external dependency is its own failure domain. None may cascade, none may be swallowed.

| Dependency | Failure | Defined behaviour |
|---|---|---|
| Browser speech recognition missing | `SpeechInput.isAvailable() === false` | typed input, chips and sample sentences; one-line notice |
| Recognition error / no speech | `SpeechInputError` | a failed turn (`low_confidence`); in `READBACK`, no speech means "no correction" |
| No device voice for the language | `canSpeak(lang) === false` | approved clip → `/api/tts` → text (always on screen) |
| Scheme JSON invalid | zod error at startup | blocking error screen naming file and field |
| Phrase missing for a language | English fallback, flagged | visible badge |
| Model extractor (optional) | no key, timeout > 4 s, invalid JSON | rule-based result, "basic mode" badge |
| Sarvam STT (call) | error / no transcript | `ERROR` event → `call_cant_hear` (type in the chat instead) |
| Cartesia TTS (call) | error / char cap | approved clip if one exists, else the line is published as text on the call page and chat |
| Turn service (call) | down / 5xx / timeout 5 s | agent publishes a fixed notice and ends the call; the web app still works |
| LiveKit (call) | cannot connect / no key | `/call` page says the call needs keys and links to the web flow |

## Directory layout

```
bharosa/
  AGENTS.md  README.md  package.json  tsconfig.json  vite.config.ts  vercel.json
  data/schemes/telangana.json   data/lexicon/{en,te,hi}.json
  docs/                         all documentation (this file and the others)
  public/clips/                 manifest.json, <lang>/<key>.wav (D48; empty until made)
  src/
    domain/       types, facts, rules, schemes (zod), requiredFacts, outputs (contracts)
    extraction/   extractor, ruleBasedExtractor, numbers, lexicon, mergeExtraction, attribution
    conversation/ machine (router) + handlers/ (describe, confirm, readback, results), turn,
                  confirmAnswer, childrenAnswer, factValues, revision, language, optOut, phrases,
                  outputs, sms, answerChips, callContract, clips
    i18n/         keys, en, te, hi, samples
    ports/        speechInput, speechOutput, smsSender, logger
    adapters/     webSpeech*, typedInput, simulatedInput, textOnlyOutput, cloudSpeechOutput,
                  clipSpeechOutput, smsPreviewSender, memoryLogger
    app/          main, App, config, data, hooks/, components/, call/ (CallPage, useCallRoom)
    testpage/     TestPage (/tests)
    testcases/    the ten required cases, eval runner
  server/         apiPlugin (dev routes), extract + speech routes, livekitToken
    turn/         contract use, sessions, engine, http server, main (npm run turn)
  agent/          Python LiveKit worker (speech adapter only) + tests
  scripts/        clips (generate, import, check), eval report, scan
  spike/          day-1 spike kit, D62 (scripts, tests, README and .env.example kept; .env, recordings and out ignored)
  tests/          unit, data, architecture, standards, eval, agent purity
  Dockerfile  docker-compose.yml  docker/nginx.conf
```

## Extension points

- **New scheme:** one object in `data/schemes/<state>.json` (`docs/adding-a-scheme.md`).
- **New state:** a new `data/schemes/<state>.json`, registered in the app's data list.
- **New language:** `src/i18n/<lang>.ts` + `data/lexicon/<lang>.json` + a native speaker's review.
- **New fact:** a deliberate change with a `decisions.md` entry (D53).
- **Phone line / real SMS:** a new adapter on the same port; the reducer is not edited.

## Out of scope (do not build)

A phone number the public can call, real SMS, user accounts, a database, analytics, payments, an
LLM in the call loop, anything that stores her facts after the session ends.

## Key-gated features

Talking works with **no key**. Keys only switch on optional adapters; see `docs/voice-call.md`
for which key lives in which `.env` and what data leaves the laptop. Keys never reach the browser
bundle (they are read without a `VITE_` prefix) and never sit in a tracked file (D21, D44).
