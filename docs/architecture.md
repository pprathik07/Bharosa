# Architecture

## Goals

1. **Trust:** eligibility is decided by deterministic code that can be tested and audited.
2. **Runs anywhere:** a fresh clone starts with no keys, no backend and no network.
3. **Swappable edges:** speech, SMS and extraction sit behind interfaces, so a phone line or a
   language model can replace a browser adapter without touching the core.
4. **Data, not code:** a new scheme, language or state is a JSON/phrase-bank change.

## Layer diagram

```
┌─────────────────────────────────────────────────────────────┐
│  UI  (src/app)            React components, hooks            │
│  renders state, forwards user input, executes effects        │
└───────────────┬─────────────────────────────────────────────┘
                │ events in / state + effects out
┌───────────────▼─────────────────────────────────────────────┐
│  CONVERSATION  (src/conversation)                            │
│  pure reducer: (state, event) -> { state, effects }          │
│  confirm-answer parsing, phrase lookup                       │
└──────┬─────────────────────┬────────────────────────────────┘
       │                     │
┌──────▼──────────┐   ┌──────▼───────────────────────────────┐
│ DOMAIN          │   │ EXTRACTION (src/extraction)          │
│ (src/domain)    │   │ free speech -> facts "heard"         │
│ facts, rules,   │   │ interface + rule-based implementation│
│ schemes, types  │   └──────────────────────────────────────┘
│ PURE. no I/O.   │
└─────────────────┘

PORTS (interfaces live in src/ports, implementations in src/adapters)
  SpeechInput   SpeechOutput   SmsSender   Logger   Clock

DATA   data/schemes/*.json   data/lexicon/*.json   src/i18n/*.ts
```

## Dependency rule (enforced by lint + `tests/architecture.test.ts`)

Arrows mean "may import".

| Layer | May import | Must NOT import |
|---|---|---|
| `domain` | nothing (only `zod` and its own files) | everything else, React, DOM, `window`, `fetch` |
| `extraction` | `domain` types | `conversation`, `app`, `adapters` |
| `conversation` | `domain`, `extraction` (interface only), `ports`, `i18n` | `app`, `adapters`, React, DOM |
| `ports` | `domain` types | everything else |
| `adapters` | `ports`, `domain` types | `conversation`, `app` |
| `i18n` | `domain` types | everything else |
| `app` | everything above | — (it is the composition root) |

`app` is the only place that constructs adapters and wires them in. The conversation layer never
knows whether input came from a microphone, a keyboard or a test.

## Ports and adapters

| Port (interface) | v1 adapters | Later |
|---|---|---|
| `SpeechInput` | `WebSpeechInput` (browser), `TypedInput`, `SimulatedInput` (tests/demo) | phone-line audio stream |
| `SpeechOutput` | `WebSpeechOutput`, `TextOnlyOutput` | phone-line TTS |
| `SmsSender` | `SmsPreviewSender` (renders a preview, sends nothing) | real SMS provider |
| `Extractor` | `RuleBasedExtractor` | `ModelExtractor` (optional, behind a key) |
| `Logger` | `MemoryLogger` (shown in a debug panel) | structured log sink |

Port contracts are defined in `docs/data-model.md` §Ports. An adapter that cannot honour a
contract must throw a typed error, never return a guess.

## The effects pattern (why the machine is pure)

The conversation reducer never speaks, renders or logs. It returns **effects** (data describing
what should happen). The UI hook executes effects through the ports. This keeps the whole
conversation testable without a browser: tests feed events in and assert on the returned
effects.

## Failure domains

| Dependency | Failure | Defined behaviour |
|---|---|---|
| Browser speech recognition missing/unsupported | `SpeechInput.isAvailable() === false` | hide mic button, show typed input and sample sentences, show a one-line notice |
| Recognition error / no speech | `SpeechInputError` | counts as a failed turn; `low_confidence` phrase |
| Browser speech synthesis has no voice for the language | `SpeechOutput.canSpeak(lang) === false` | text-only output; reply text is always on screen anyway |
| Scheme JSON invalid | zod parse error at startup | app shows a blocking error screen naming the file and field; never runs with bad data |
| Phrase missing for a language | `phrase()` falls back to English and flags `fallbackLanguageUsed` | visible badge in the UI |
| Extractor throws | caught in the hook | treated as "nothing extracted"; flow continues to confirmation questions |

No failure may be silently swallowed. Each is either handled as above, logged, or re-thrown.

## Directory layout (the dev must create exactly this)

```
bharosa/
  AGENTS.md  README.md  package.json  tsconfig.json  vite.config.ts  .env.example
  data/
    schemes/telangana.json
    lexicon/en.json  te.json  hi.json
  docs/                         (these files)
  src/
    domain/
      types.ts                  all domain types (see data-model.md)
      facts.ts                  empty facts, deriveFacts, status helpers
      rules.ts                  evaluateScheme, evaluateAll
      schemes.ts                zod schemas + loadSchemes()
      requiredFacts.ts          which facts to ask, in order
    extraction/
      extractor.ts              Extractor interface
      ruleBasedExtractor.ts
      numbers.ts                number-word / digit normaliser (te, hi, en)
      lexicon.ts                lexicon loader + matcher
    conversation/
      machine.ts                reducer
      events.ts  effects.ts  state.ts
      confirmAnswer.ts          parse a direct answer for one fact
      language.ts               detect language of an utterance
      optOut.ts                 opt-out matcher
      phrases.ts                phrase(key, lang, params) -> SpokenLine
    i18n/
      keys.ts  en.ts  te.ts  hi.ts
    ports/
      speechInput.ts  speechOutput.ts  smsSender.ts  logger.ts
    adapters/
      webSpeechInput.ts  typedInput.ts  simulatedInput.ts
      webSpeechOutput.ts  textOnlyOutput.ts
      smsPreviewSender.ts  memoryLogger.ts
    app/
      main.tsx  App.tsx
      hooks/useSession.ts
      config.ts  data.ts  env.d.ts
      styles/      tokens.css layout.css call.css dock.css results.css pages.css
      components/  Header (+SAMPLE banner), Stepper, DemoControls, CallCard (transcript, try-saying, chips),
                   Dock (notices, echo, prompt, typed answer, Stop/Talk/Replay, live words), FactsColumn,
                   SchemesColumn (verdicts, rule trace, SMS), FooterLinks, DebugPanel, DataErrorScreen,
                   CrashScreen, Bi, Icons, text.ts        (D32, D33: names differ from the first plan)
    testpage/
      TestPage.tsx              route /tests, runs src/testcases/*.ts in the browser
    testcases/
      cases.ts                  the ten required cases, shared with vitest
  tests/
    domain/  extraction/  conversation/  data/  architecture.test.ts  logs.test.ts
    fixtures/model-output.json
  Dockerfile  docker-compose.yml  docker/nginx.conf   (D34: `docker compose up --build`, port 8080)
  server/                       OPTIONAL, NOT BUILT YET (P5b): holds keys, see 'Key-gated features'
    index.ts  routes/extract.ts  schema.ts  .env.example   (.env is git-ignored)
```

## Extension points (how things are added without rewrites)

- **New scheme:** add an object to `data/schemes/<state>.json`. No code change. Tests in
  `tests/data/` validate it.
- **New state:** add `data/schemes/<state>.json` and register it in a `STATES` list. No engine
  change.
- **New language:** add `src/i18n/<lang>.ts` and `data/lexicon/<lang>.json`. Completeness is
  enforced by a test.
- **New fact:** requires a `decisions.md` entry (it changes extraction, confirmation and the
  rule DSL). Not allowed without asking.
- **Real SMS / phone line / model extractor:** implement the port. Never edit the machine.

## Out of scope for v1 (do not build)

Live phone line, real SMS sending, user accounts, a database, a *required* backend (the optional key-holding `server/` is allowed, D1), analytics, payments,
anything that stores a user's facts after the session ends.

## Key-gated features (optional server)

Talking works with **no key**: the default speech is the browser's own. Keys only enable
optional upgrades, through adapters on the existing ports. The app never depends on them.

```
 browser app ──(only if VITE_EXTRACTOR=model)──► server/  POST /api/extract
                                                   │ fixed prompt, temperature 0
                                                   ▼
                                              model provider (key in server/.env)
```

- `server/` is outside `src/` and is **not** imported by it. The browser only calls it through
  `ModelExtractor` (an adapter implementing `AsyncExtractor`, see data-model.md §6).
- The route returns JSON validated by the same zod `ExtractionResultSchema` the app uses.
  Free text, extra fields, or values out of range are rejected.
- Timeout 4 s. Any failure → the app uses `RuleBasedExtractor` and shows a "basic mode" badge.
- The server never logs request text, never stores anything, accepts localhost origins only in
  dev, and has a simple per-IP rate limit.
- Later (D23): Sarvam speech-to-text/text-to-speech routes behind new `SpeechInput` /
  `SpeechOutput` adapters. Not before the feature freeze.
