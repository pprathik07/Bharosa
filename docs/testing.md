# Testing

Tests are the proof. The demo video, the deck and the test page all lean on them.
Runner: **Vitest**. Everything must pass **offline, with no keys**.

## 1. Layers

| Layer | Folder | What it covers |
|---|---|---|
| Unit — domain | `tests/domain/` | every op and boundary, precedence, derived facts, purity |
| Unit — extraction | `tests/extraction/` | number words/digits (te, hi, en), lexicon matching, extractor on fixtures |
| Unit — conversation | `tests/conversation/` | `parseAnswer`, opt-out, language detection, phrase completeness |
| Scenario | `tests/conversation/scenarios.test.ts` | scripted sessions through `reduce`, asserting on states and effects |
| Data | `tests/data/` | zod validation, SAMPLE/VERIFIED rules, no phone/address/URL in text |
| Architecture | `tests/architecture.test.ts` | forbidden imports (see architecture.md) |
| Privacy | `tests/logs.test.ts` | logs contain no fact values, names, numbers, transcripts |
| In-browser | route `/tests` | the ten required cases, same code as vitest |

The ten required cases live **once** in `src/testcases/cases.ts` as data plus an assertion
function. Vitest imports them; the `/tests` page imports them. One source of truth.

## 2. Shared fixtures

```ts
// all facts below are status 'confirmed', source 'direct_answer'
export const FACTS_A = {
  age: 35, maritalStatus: 'widowed',
  children: { count: 2, ages: [10, 7] },
  monthlyIncome: 6000, rationCard: true,
};
```

Simulated session input uses `SimulatedInput`, which emits `Transcript` objects with a chosen
`text`, `confidence` (default 0.9) and `channel`.

## 3. The ten required cases

Each case has an id, input, and exact expected outcome. A case passes or fails; there is no
"partially".

| # | id | Input | Expected |
|---|---|---|---|
| 1 | `widow_qualifies` | Session with sample sentence, then answers: age `35`; `widowed`; `two children, 10 and 7`; income `6000`; `I have a ration card` | `widow_pension` = `QUALIFIES`, rules R1 R2 R3 all pass; `child_scholarship` = `QUALIFIES`; `ration_card` = `DOES_NOT_QUALIFY` failed `[R1]` |
| 2 | `income_missing_may_qualify` | Same, but income answered `I don't know` | `widow_pension` = `MAY_QUALIFY`, `missingFacts: ['monthlyIncome']`; `ration_card` still `DOES_NOT_QUALIFY` (precedence); next effect is `SPEAK ask_missing` naming monthly income; no failure counted |
| 3 | `income_fails_rule` | Same as 1 but income `12000` | `widow_pension` = `DOES_NOT_QUALIFY`, `failedRuleIds: ['R3']`; spoken line names `R3` and its description; `child_scholarship` = `QUALIFIES` |
| 4 | `correction_overrides_heard` | Description says "two children"; at the children question answer `three children, 12, 9 and 4` | confirmed `children.count === 3`, `ages [12,9,4]`; `FactsTableRow.overridden === true`; a `fact_overridden` log event; derived `hasChildUnder18 === true` |
| 5 | `bare_yes_rejected` | At the ration-card question, each of: `yes`, `అవును`, `हाँ`, `ok`, `no`, `లేదు` | each: `invalid`; state still `CONFIRM_FACT` with `currentFact === 'rationCard'`; effects include `SPEAK reask_value` then `SPEAK ask_rationCard`; fact stays unconfirmed; `consecutiveFailures` +1 |
| 6 | `two_low_confidence_offers_helpline` | In `CONFIRM_FACT`, two speech transcripts with confidence `0.3` | each speaks `low_confidence`; after the second: `SPEAK helpline_offer` whose text contains `HELPLINE-PLACEHOLDER`, plus `SHOW_INPUT_HELP`; state unchanged; a typed answer afterwards is accepted normally |
| 7 | `out_of_scope_gets_helpline` | In `DESCRIBE`: `what is the weather today` | `SPEAK out_of_scope` containing `HELPLINE-PLACEHOLDER`; state stays `DESCRIBE`; failure `out_of_scope` logged; no facts stored |
| 8 | `opt_out_closes_at_once` | From each state, `stop`, `వద్దు`, `मत करो` | state `CLOSED`, `closedReason 'opt_out'`, `SPEAK opt_out_ack`, `STOP_LISTENING`; any later event returns no effects. Also: `don't stop` does NOT close; a low-confidence transcript containing `stop` DOES close |
| 9 | `typed_equals_voice` | The same transcript text sent once as `channel: 'speech'` (confidence 0.9, via `SimulatedInput` through the speech adapter) and once as `channel: 'typed'` | identical final `facts`, `results` and `ResultCard[]` (deep equal) |
| 10 | `extractor_matches_fixture` | `tests/fixtures/model-output.json` (≥ 8 entries incl. both demo sentences, te / en / hi, mixed-script) | for every entry `RuleBasedExtractor.extract(text, lang)` deep-equals `expectedFacts` and `schemeKeywordFound` |

`tests/fixtures/model-output.json` entry shape:

```json
{ "text": "…", "lang": "te", "expectedFacts": { "maritalStatus": "widowed",
  "children": { "count": 2, "ages": [] } }, "schemeKeywordFound": false }
```

The file is authored by hand (it stands in for what a model would return). It is the contract
the rule-based extractor must meet, and the contract a future `ModelExtractor` must also meet.

## 4. Additional required tests (not optional)

**Domain**
- Each `op` at its boundary: age `18` with `gte 18` passes, `17` fails; income `9999`/`10000`
  with `lt 10000`.
- Fail + unknown → `DOES_NOT_QUALIFY`; unknown only → `MAY_QUALIFY`.
- A `heard` fact is treated as missing.
- `hasChildUnder18`: ages incomplete → missing; count `0` → `false`; ages `[18, 20]` → `false`.
- `failedRuleIds` and `missingFacts` ordering.
- Purity: same input twice → deep equal; input object is not mutated (deep-freeze the input).
- `requiredFacts` for the three SAMPLE schemes is exactly
  `['age','maritalStatus','children','monthlyIncome','rationCard']` (land not asked).

**Extraction and parsing**
- `numbers.ts`: `35`, `௩௫`-style digits are out of scope; required: ASCII digits, Telugu words
  (`ఒకటి … పది`, `ఇద్దరు`, `ముగ్గురు`, `వేలు`, `వంద`, `లక్ష`), Hindi words
  (`एक … दस`, `हज़ार`, `सौ`, `लाख`), English words (`two`, `eight thousand`, `lakh`).
- `eight thousand` → 8000; `ఎనిమిది వేలు` → 8000; `आठ हजार` → 8000; `8000` → 8000.
- `parseAnswer` per fact: one accepted and one rejected example for each row of
  conversation-flow.md §10, in each of te / hi / en.
- Language detection: Telugu text → `te`; Telugu with English words → `te`; digits only keeps the
  previous language; tie keeps the previous language.

**Conversation**
- Phrase completeness: every `PhraseKey` exists in `en` and `te`.
- Every state reacts to every event type (no unhandled event) — table-driven test.
- `CLOSED` returns no effects for any event.
- Failure counter: increments, resets on success, offers the helpline at 2, offers again only
  after 2 more.
- The machine never produces `confirmed` from an extractor result.

**Data**
- SAMPLE rules: `sourceUrl === 'SOURCE-URL-PLACEHOLDER'`.
- VERIFIED requires an ISO `lastChecked` and an `https://` URL.
- Condition value types match their fact.
- No phone-number pattern or street-address pattern in `office` / `documents`.
- Intentionally invalid fixture files fail with a message naming the file and field.

**Optional model extractor (mock the server; never call a real model in tests)**
- A valid server response is merged: model wins on overlap, `schemeKeywordFound` is an OR.
- Invalid JSON, extra fields, free text, or out-of-range values are rejected → rule-based fallback.
- A response slower than 4 s is aborted → rule-based fallback.
- No key / server down / `VITE_EXTRACTOR=rules` → app behaves exactly as in the base cases and
  shows the "basic mode" badge.
- A model-invented fact is stored as `heard` only; a direct answer overrides it (reuse case 4).
- The full ten-case suite passes with the server completely absent.

**Architecture and privacy**
- Forbidden imports per the matrix in architecture.md fail the test.
- No `any` in `src/` (grep test); no string literal containing Telugu/Devanagari characters
  outside `src/i18n/`, `data/` and `tests/`.
- A full scenario's serialised logs contain none of: `35`, `6000`, the user's sentences.

## 5. The `/tests` page

- Lists the ten cases with a green PASS / red FAIL badge, one line of "what it checks", and an
  expandable "details" (input and actual vs expected).
- "Run all" button and a summary line `10/10 passed`.
- Runs entirely in the browser with no network. This page is shown in the demo video.

## 6. Definition of done for the project

- [ ] `npm run typecheck`, `npm run lint`, `npm test` all green on a fresh clone with no `.env`
- [ ] `/tests` shows 10/10
- [ ] Full flow works with mic disabled (typed + sample sentences) and gives the same result
- [ ] Every Telugu string reviewed by a Telugu speaker
- [ ] Every scheme either `SAMPLE` (badge visible) or `VERIFIED` with source and date
- [ ] README commands work exactly as written
