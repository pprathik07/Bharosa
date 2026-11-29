# Decisions

Format: **DECIDED** = follow it. **OPEN** = unanswered; ask before depending on it.
If you hit a choice not covered here, add it under OPEN QUESTIONS and stop on that item.

## Decided

| ID | Decision | Why |
|---|---|---|
| D1 | **Vite + React + TypeScript front end.** Plus an **optional tiny Node/TypeScript server in `server/`** whose only job is to hold API keys for optional upgrades. The app must never require the server. | The model extractor (D2) needs a key, and a key must never sit in browser code. |
| D2 | **Rule-based extractor is the default and always works. An optional `ModelExtractor` is in v1 scope, key-gated.** It only produces `heard` facts. On no key, server down, timeout (> 4 s), invalid response, or any error, the app silently uses the rule-based result and shows a "basic mode" badge. | Better extraction when a key exists; zero dependence on it. Safe because every heard fact is re-confirmed by a direct answer. |
| D3 | **Telugu + English in v1. Hindi is a stretch** (phrase bank + lexicon, English fallback). | Telugu is the tested language. |
| D4 | **3 schemes in v1:** widow pension, child scholarship, ration card. Housing and skills are stretch. | "One core flow, not a full product." Three schemes show all three outcomes. |
| D5 | Only **deciding facts** (used by an active rule) are asked. With the SAMPLE data: age, marital status, children, income, ration card. Land and occupation are extracted but not asked. | Fewer questions; adding a land rule makes the app ask it automatically. |
| D6 | Questions are **neutral** and never repeat the heard value. | Repeating invites a polite "yes". |
| D7 | Low confidence = `0 < confidence < 0.6` or empty transcript. `null`/`0` = "not provided", not low. Typed input never triggers it. | Browsers often omit or zero the score. Verify on the demo browser. |
| D9 | Logs hold state names, fact **names**, statuses, rule IDs, outcomes. Never values, names, numbers or transcripts. Enforced by the `LogEvent` type. | PII minimisation. |
| D10 | Conversation is a pure reducer returning **effects**; the UI executes them. | Testable without a browser. |
| D11 | SMS is a **preview only**. `sent` is the literal `false`. | No provider, no registration. |
| D12 | **No live phone line.** The browser simulates the call; speech/SMS sit behind ports so a phone line can replace them later. | Needs registration; brief does not require it. |
| D13 | All scheme data is `SAMPLE` until a human verifies it. SAMPLE shows a visible badge on every result and in the SMS. | Never present invented rules as real. |
| D14 | All Telugu text is DRAFT until the owner (a Telugu speaker) reviews it. The dev never rewrites Telugu wording. | Quality and trust. |
| D15 | Tap-to-talk, one utterance per tap, no barge-in. Recognition off while speaking. | Avoids echo and complexity. |
| D16 | Result precedence: any failed rule → `DOES_NOT_QUALIFY`; else any missing fact → `MAY_QUALIFY`; else `QUALIFIES`. | Defined in rules-engine.md. |
| D17 | Children are confirmed as **count and ages**; `hasChildUnder18` is derived and is missing unless ages are complete. | The rule needs ages. |
| D18 | A "don't know / skip" answer leaves the fact missing, is not a failure, and the fact is asked once more after results (`ask_missing`), then not again. | Lets `MAY_QUALIFY` be shown honestly. |
| D19 | No persistence of any kind. | Privacy. |
| D20 | Numbers are spoken as digits in te/hi and as words in en in v1; always shown as digits. | Number-to-words in Telugu/Hindi is a time sink. |
| D21 | **Keys never ship.** Keys live only in `server/.env` (git-ignored). `.env.example` files contain empty placeholders. Judges' fresh clone runs in basic mode. Use the owner's own keys, never a client's. | The brief requires the repo to start without secret keys. |
| D22 | When the model extractor is on, the model's facts are merged with the rule-based facts (model wins on overlap). `schemeKeywordFound` is true if either says true. The server returns only schema-validated JSON, never free text. | Reduces false out-of-scope; confirmation is the safety net. |
| D23 | **Premium voice (Sarvam speech-to-text / text-to-speech via `server/`) is a stretch, only after the feature freeze and 10/10 cases.** It plugs in as new `SpeechInput` / `SpeechOutput` adapters. | Browser Telugu recognition is weak; this is the upgrade path, but it is the biggest schedule risk. |
| D24 | Data sent to a model provider is the free-speech description only. The README and deck must disclose this, and the UI shows an "AI extraction on" badge when it is active. | Honesty about where speech text goes. |
| D25 | Docs live in `docs/`; `AGENTS.md` sits at the repo root. (was Q1) | Matches every reference in the docs. |
| D26 | Only `app`, `testpage`, `testcases` (and `tests/`) import `data/*.json` and `tests/fixtures/*.json` (the shared case inputs, which hold Telugu/Hindi text that may not live in `src/`). They pass the parsed value to `loadSchemes(raw, fileName)` / the lexicon loader; `domain` and `extraction` never import JSON. (was Q2) | Keeps domain and extraction pure. Enforced by `tests/layers.json` `dataImporters`. |
| D27 | `conversation` may import any `extraction` module (incl. `numbers.ts`, `lexicon.ts` for `confirmAnswer.ts`), not only the interface. (was Q3) | conversation-flow.md §10 requires it. |
| D28 | `testcases` may import domain, extraction, conversation, ports, adapters, i18n, zod; no DOM. `testpage` is like `app` minus importing `app`. (was Q4) | Shared by vitest and the browser `/tests` page. |
| D29 | "D8" in conversation-flow.md means D20 (numbers spoken as digits in te/hi). (was Q5) | Typo in the docs. |
| D30 | Output contracts (`SpokenLine`, `ResultCard`, `SmsPreview`, `FactsTableRow`), `PhraseKey` and `StateName` live in `src/domain/outputs.ts`; `src/i18n/keys.ts` re-exports `PhraseKey`. | Ports and i18n may import only the domain, and both need these types. |
| D31 | Contract additions made while building P3: `SessionState.heard` (extracted values kept for the facts table), `MachineContext.lexicon`, `parseAnswer(fact, text, lexicon)` (the lexicon is merged across languages, so no `lang` argument), LogEvent `{ type: 'sms_truncated' }`, phrase keys `fact_occupation`, `value_*`, `outcome_*`, `sms_*`. `Fact<K>` is a discriminated union so "value is null iff missing" is checked by the compiler. | Needed by data-model.md §4 (heard vs confirmed, SMS truncation flag) without widening any type. |
| D32 | UI is a call screen, not a chat: one question at a time with a talk button, value-carrying answer chips (each chip's text is a lexicon value phrase, proven by `tests/conversation/answerChips.test.ts`), a live details checklist, and verdict cards with a rule trace. `RuleLine` gains `fact` and `value` (her confirmed answer); `ResultCard` gains `unknownRules`. The call starts on a button press, not on load. Privacy copy says exactly what happens: the page stores nothing; in Chrome, speech goes to Google's recogniser. | Reviewer checklist: self-explaining first screen, visible correction, rule trace with her answer and source, no misleading claims; browsers only allow speech after a user gesture. |
| D33 | Design-sheet UI (indigo/saffron tokens, light + dark theme, bilingual labels with English gloss, Talk-Confirm-Results stepper, 3 columns, mic dock). The "I heard" card is an echo of her direct answer with **Say again**, not a "Correct" button: a tap that approves a value without saying it would be confirm-by-yes (rule 4). New `REOPEN_FACT` event re-asks a fact (Say again / tap a confirmed fact); her earlier value stays until the new answer replaces it. `SpokenLine.params` lets the UI show the English gloss. A correction is flagged only when the answer contradicts what was heard (adding children's ages is not a correction). Prototype controls play scripted callers through `SimulatedInput` and are labelled as not part of the product. | Owner's design, kept within AGENTS.md rules 4-6 and reviewer point 6 (no misleading claims). |
| D34 | Messy real-world speech: filler sounds are ignored; a self-correction (`actually`, `no wait`, `sorry`, `కాదు`, `अंटే`, `नहीं नहीं`, …) makes the value said after it win, falling back to the whole answer; she can revise an earlier answer by voice (`actually, change my age to 40`) only when a revision cue, exactly one other fact's name and a value after it are all present; romanized Hindi/Telugu (Hinglish/Tenglish) are in the lexicons, with a guard so English `do not` is never Hindi `do` = 2. The recogniser's interim words are shown live (display only). Docker: `docker compose up --build` builds, runs the test suite, and serves the static app with nginx on 0.0.0.0:8080; no `.env` or key at any step; a "Basic mode · no API key needed" badge says so. | Judging criteria: code-switching, self-corrections, filler removal, real-time feel; the submission checklist's zero-fail Docker boot. Every value is still one she stated (rule 4). |

## OPEN QUESTIONS (add new ones here)

_None open._

## Rejected (do not build)

- An LLM deciding eligibility, or an LLM generating the spoken result text.
- A required backend or a database.
- A real SMS provider or a real phone number.
- WhatsApp integration.
- Persisting facts, transcripts or logs.
- Inventing scheme rules, amounts, offices, phone numbers, addresses or URLs.
- Copying code from any client project, or using a client's keys.
