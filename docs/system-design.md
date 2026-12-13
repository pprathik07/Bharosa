# System design

## 1. What runs where

The app runs **in the browser** and works with **no backend and no keys**. An optional tiny Node
server (`server/`) exists only to hold keys for optional upgrades (the model extractor and Gemini
speech for the web app). The call over the browser (D46) adds two more optional parts, the turn
service (`server/turn/`) and the LiveKit agent (`agent/`); see `docs/voice-call.md`.

```
 user ── mic / keyboard ──► SpeechInput / TypedInput adapter
                                   │  Transcript
                                   ▼
                          useSession hook (src/app/hooks)
                                   │  SessionEvent
                                   ▼
                 reduce(state, event, ctx)   (pure, src/conversation)
                                   │  { state, effects[] }
                                   ▼
                          effect executor (in the hook)
        ┌──────────────┬───────────┴───────────┬──────────────┐
        ▼              ▼                       ▼              ▼
   SpeechOutput    React state             Logger         SmsSender
   (TTS / text)    (facts, cards, sms)    (no PII)        (preview only)
```

Static files only: `npm run build` produces a folder that any static host can serve (this is
also what the optional live link is).

## 2. One turn, end to end

1. User taps the mic and speaks, or types and presses Enter, or taps a sample sentence.
2. The adapter emits a `Transcript { text, confidence, lang, channel }`.
3. The hook dispatches `{ type: 'USER_TRANSCRIPT', transcript }`.
4. `reduce` runs the global guards, then the state handler, returning `state` and `effects`.
5. The hook stores the new state, then executes effects **in order**:
   - `SPEAK` → `SpeechOutput.speak(line)` (awaited, one at a time). The line text is also
     appended to the on-screen transcript before speaking, so text is always visible.
   - `SHOW_FACTS` / `SHOW_RESULTS` / `SHOW_SMS` → React state used by the components.
   - `LOG` → `Logger.log(event)`.
   - `SHOW_INPUT_HELP` → highlights the typed box and the helpline line.
   - `STOP_LISTENING` → `SpeechInput.stop()`.
6. When all `SPEAK` effects finish, the mic is re-armed ("Tap to answer").

## 3. Speech behaviour (browser)

- **Hands-free after one tap** (D43, replacing tap-to-talk): one tap turns the mic on, and after
  every reply the app listens again by itself until the call ends, she taps the mic, types, or the
  recogniser reports silence or an error. No barge-in on the web. Recognition is stopped while
  the app is speaking, so it never hears itself.
- Recognition language codes: `te-IN`, `hi-IN`, `en-IN`. Use `webkitSpeechRecognition` when the
  unprefixed API is absent. Request interim results for the live transcript; use the final
  result's first alternative for `text` and `confidence`.
- Telugu recognition in browsers is **unreliable**. The typed box and sample sentences are
  always visible and are part of the demo, not a hidden fallback.
- If `SpeechInput.isAvailable()` is false (e.g. Firefox), hide the mic and show a one-line
  notice. The app is fully usable.
- Chrome's recogniser sends audio to the vendor's service. That means it needs a network and is
  not private. State this in the README and the deck ("what it depends on").
- Speech output: pick the first `speechSynthesis` voice whose `lang` starts with the target
  language. If none exists, `SpeechOutput.canSpeak(lang)` is false and output is text-only.

## 4. Session lifecycle

- A session is created when the page loads or when "Start over" is pressed. `SESSION_START`
  is dispatched once.
- "Start over" discards all state (facts, logs shown in the debug panel) and creates a new one.
- Nothing is persisted. Closing the tab ends the session and everything is gone.
- After `CLOSED`, the text/typing box is disabled and a "Start over" button is shown.

## 5. Configuration

`.env.example` (all optional, none secret):

```
# Default UI/reply language: te | hi | en
VITE_DEFAULT_LANG=te
```

There must be **no** variable that is required to start. The app must also run with no `.env`
file at all.

Optional model config (`.env` or `server/.env`, never committed): `GEMINI_API_KEY` (the only
provider, D59), and optionally `MODEL_NAME`. The routes live in the Vite dev server
(`server/apiPlugin.ts`), so `npm run dev` is all it takes; the static build (Docker) has no route
and stays in basic mode. If the key is missing, the route is unreachable, slow (> 4 s) or returns
anything off-schema, the app silently uses the rule-based extractor; the header's More menu then says
"Basic mode". When a key is configured the More menu says "AI extraction on" and the talk card shows the
chip "AI hears your first sentence" (D24, D36, D66).

## 6. Logging

`MemoryLogger` stores `LogEvent[]` (type defined in `data-model.md` §6, which has no field that
can hold a fact value, name, number or transcript). A debug panel (shown with `?debug=1`) lists
events. `tests/logs.test.ts` runs a full scenario and asserts that no serialised log event
contains any of the test fixture's fact values, names or transcript text.

## 7. Screens and layout (single page)

```
┌───────────────────────────────────────────────────────────────┐
│ Bharosa      [te | hi | en]      SAMPLE DATA badge   Start over│
├───────────────────────┬───────────────────────────────────────┤
│ Conversation          │ Facts table  (heard / confirmed)       │
│  agent & user lines   │ Result cards (one per scheme)          │
│                       │ SMS preview                            │
│ [ 🎤 Tap to answer ]  │ (debug panel when ?debug=1)            │
│ [ typed input   ][⏎]  │                                        │
│ sample sentences      │                                        │
├───────────────────────┴───────────────────────────────────────┤
│ Simulated call. Not a live phone line. Sample data, not official│
└───────────────────────────────────────────────────────────────┘
Route /tests  → test page (see testing.md)
```

Rules for components:
- Components take the output contracts as props (`FactsTableRow[]`, `ResultCard[]`,
  `SmsPreview`, `SpokenLine`). They do not compute eligibility and do not build sentences.
- A `ResultCard` with `dataStatus === 'SAMPLE'` **must** show a visible "SAMPLE data" badge.
- Large readable text, strong contrast, keyboard operable, `aria-live="polite"` on the
  conversation area, all controls labelled.
- Telugu and Devanagari text must render with a font stack that covers them (system fonts are
  fine; do not rely on a web font that needs a network).

## 8. Error screens

- Invalid scheme/phrase/lexicon data → blocking screen: file, field, and what is wrong. The
  conversation does not start.
- Unsupported browser features → inline notices, never a crash.

## 9. Scripts (package.json)

```
dev        vite
build      tsc --noEmit && vite build
preview    vite preview
test       vitest run
test:watch vitest
typecheck  tsc --noEmit
lint       eslint . --max-warnings 0
check      typecheck + lint + test
scan       tsx scripts/scan.ts            (secrets and client names, D44)
eval       tsx scripts/eval-report.ts     (writes docs/eval-report.md, D57)
turn       tsx server/turn/main.ts        (the call's turn service, D46)
clips:*    list | generate | import | check, each with --lang te|hi|en (D48)
preflight  tsx scripts/preflight.ts       (before a live call, D61)
```

`npm test` must pass offline. CI is optional; if added, it runs `typecheck`, `lint`, `test`.

## 10. Optional / stretch (only after everything in build-plan.md is done)

- Premium voice: superseded. The call over the browser (D46, D47) uses Sarvam and Cartesia in
  `agent/`; the web app keeps the browser voice and optional Gemini speech.
- Hindi phrase bank and lexicon: done (D40).
- Live link on a static host: `vercel.json` (D41, D55).

## 11. Model extractor (key-gated, in v1 scope)

Flow in the hook, **only for the first description (`GREETING` or `DESCRIBE`) and only when
`/api/extract/status` reports a key** (D36):

1. Start the rule-based extraction (sync) as the baseline.
2. Call `ModelExtractor.extractAsync(text, lang, signal)` with a 4 s abort timeout.
3. If it succeeds and validates, merge: `facts = { ...rules.facts, ...model.facts }` (model wins on
   overlap), `schemeKeywordFound = rules || model`. Otherwise use the rule-based result alone.
4. Attach the merged result to the event as `extraction`. The reducer uses it instead of calling
   the sync extractor.

Everything the model returns is stored as `heard`. It can never be `confirmed`, so a wrong or
invented value cannot affect eligibility: every deciding fact is re-asked and the direct answer
wins. The model is never used for confirmation, eligibility, or spoken output.
