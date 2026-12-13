# Data model and output contracts

Domain types live in `src/domain/types.ts`, output contracts and `StateName` in
`src/domain/outputs.ts`, conversation types (`SessionState`, `MachineContext`) in
`src/conversation/state.ts` and `src/conversation/turn.ts`, and port interfaces in `src/ports/*.ts`.
All JSON is validated with zod at load. **No type may be widened to `any` or `unknown` to make
something compile.**

## 1. Primitives

```ts
export type Lang = 'te' | 'hi' | 'en';

export type FactKey =
  | 'age'
  | 'maritalStatus'
  | 'children'
  | 'landAcres'
  | 'monthlyIncome'
  | 'rationCard'
  | 'occupation';

export type MaritalStatus = 'widowed' | 'married' | 'separated' | 'divorced' | 'single'; // D52

export interface Children {
  count: number;      // integer >= 0
  ages: number[];     // integer ages in years; complete only when ages.length === count
}

export interface FactValueMap {
  age: number;                // integer 1..120
  maritalStatus: MaritalStatus;
  children: Children;
  landAcres: number;          // >= 0, decimals allowed
  monthlyIncome: number;      // integer rupees >= 0
  rationCard: boolean;
  occupation: string;         // free text, NEVER used by rules in v1, NEVER logged
}

export type FactStatus = 'missing' | 'heard' | 'confirmed';
export type FactSource = 'speech' | 'typed' | 'direct_answer';

export interface Fact<K extends FactKey> {
  status: FactStatus;
  value: FactValueMap[K] | null;   // null iff status === 'missing'
  source: FactSource | null;       // null iff status === 'missing'
}

export type Facts = { [K in FactKey]: Fact<K> };
```

### Derived facts (computed, never stored, never asked directly)

```ts
export type DerivedFactKey =
  | 'age' | 'maritalStatus' | 'landAcres' | 'monthlyIncome' | 'rationCard'
  | 'hasChildUnder18';

export interface DerivedFactValueMap {
  age: number; maritalStatus: MaritalStatus; landAcres: number;
  monthlyIncome: number; rationCard: boolean;
  hasChildUnder18: boolean;   // true iff any age < 18; requires children confirmed AND ages complete
}
```

`deriveFact(facts, key)` returns `{ state: 'known', value } | { state: 'missing' }`. A derived
fact is `missing` unless its source fact has `status === 'confirmed'` (and, for
`hasChildUnder18`, `ages.length === count`).

## 2. Scheme data (JSON file `data/schemes/<state>.json`)

```ts
export interface Localized { en: string; te?: string; hi?: string }          // en is required
export interface LocalizedList { en: string[]; te?: string[]; hi?: string[] }

export type Op = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte';

export interface Condition {
  fact: DerivedFactKey;
  op: Op;
  value: number | string | boolean;     // type must match the fact (validated)
}

export interface Rule {
  id: string;                  // unique within the scheme, e.g. "R1"
  description: Localized;      // plain words, <= 20 words
  condition: Condition;
  status: DataStatus;          // D35: each rule has its own provenance
  sourceUrl: string;           // "SOURCE-URL-PLACEHOLDER" while SAMPLE; https:// once VERIFIED
  lastVerifiedAt: string | null; // ISO date once VERIFIED; null while SAMPLE
}

export type DataStatus = 'SAMPLE' | 'VERIFIED';

export interface Scheme {
  id: string;                  // snake_case, unique across the file
  name: Localized;
  status: DataStatus;
  lastChecked: string | null;  // ISO date "YYYY-MM-DD"; required iff VERIFIED
  sourceUrl: string;           // https URL iff VERIFIED, else "SOURCE-URL-PLACEHOLDER"
  rules: Rule[];               // all must pass; 1..6 rules
  documents: LocalizedList;
  office: Localized;           // nearest-office text; never an invented address
}

export interface SchemeFile {
  state: string;               // "telangana"
  schemes: Scheme[];
}
```

**Validation rules (enforced by zod + `tests/data/`):**
- `VERIFIED` requires `lastChecked` (ISO date) and an `https://` `sourceUrl`.
- Every **rule** carries the same pair (`status`, `sourceUrl`, `lastVerifiedAt`) with the same rules (D35).
  A `VERIFIED` scheme needs every rule `VERIFIED`; a `SAMPLE` scheme may have some rules verified already.
- `SAMPLE` requires `sourceUrl === "SOURCE-URL-PLACEHOLDER"`.
- Rule IDs unique within a scheme; scheme IDs unique within the file.
- `Condition.value` type matches its fact (number for age/income/land, boolean for
  rationCard/hasChildUnder18, a `MaritalStatus` for maritalStatus).
- No `office` or `documents` text may contain a phone number or a street address (regex test).
- Strings must not contain the characters of a URL unless `sourceUrl`.

### Example (all values SAMPLE — thresholds are NOT real eligibility rules)

Three of the five schemes in `data/schemes/telangana.json`, abridged (only `en` text shown;
the file also has `te` and `hi`, and `housing_support` and `skills_training`). Every rule carries
its own provenance (D35).

```json
{
  "state": "telangana",
  "schemes": [
    {
      "id": "widow_pension",
      "name": { "en": "Widow pension" },
      "status": "SAMPLE",
      "lastChecked": null,
      "sourceUrl": "SOURCE-URL-PLACEHOLDER",
      "rules": [
        { "id": "R1", "description": { "en": "You are widowed" },
          "condition": { "fact": "maritalStatus", "op": "eq", "value": "widowed" }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null },
        { "id": "R2", "description": { "en": "You are 18 or older" },
          "condition": { "fact": "age", "op": "gte", "value": 18 }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null },
        { "id": "R3", "description": { "en": "Your monthly income is under 10000 rupees" },
          "condition": { "fact": "monthlyIncome", "op": "lt", "value": 10000 }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null }
      ],
      "documents": { "en": ["SAMPLE document 1", "SAMPLE document 2"] },
      "office": { "en": "OFFICE-PLACEHOLDER" }
    },
    {
      "id": "child_scholarship",
      "name": { "en": "Child scholarship" },
      "status": "SAMPLE",
      "lastChecked": null,
      "sourceUrl": "SOURCE-URL-PLACEHOLDER",
      "rules": [
        { "id": "R1", "description": { "en": "You have a child under 18" },
          "condition": { "fact": "hasChildUnder18", "op": "eq", "value": true }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null },
        { "id": "R2", "description": { "en": "Your monthly income is under 20000 rupees" },
          "condition": { "fact": "monthlyIncome", "op": "lt", "value": 20000 }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null }
      ],
      "documents": { "en": ["SAMPLE document 1"] },
      "office": { "en": "OFFICE-PLACEHOLDER" }
    },
    {
      "id": "ration_card",
      "name": { "en": "Ration card" },
      "status": "SAMPLE",
      "lastChecked": null,
      "sourceUrl": "SOURCE-URL-PLACEHOLDER",
      "rules": [
        { "id": "R1", "description": { "en": "You do not already have a ration card" },
          "condition": { "fact": "rationCard", "op": "eq", "value": false }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null },
        { "id": "R2", "description": { "en": "Your monthly income is under 15000 rupees" },
          "condition": { "fact": "monthlyIncome", "op": "lt", "value": 15000 }, "status": "SAMPLE",
          "sourceUrl": "SOURCE-URL-PLACEHOLDER", "lastVerifiedAt": null }
      ],
      "documents": { "en": ["SAMPLE document 1"] },
      "office": { "en": "OFFICE-PLACEHOLDER" }
    }
  ]
}
```

Real values replace SAMPLE values **only** after a human checks the official scheme page, sets
`status: "VERIFIED"`, fills `lastChecked` and `sourceUrl`. The dev must not do this.

## 3. Engine outputs

```ts
export type RuleOutcome = 'pass' | 'fail' | 'unknown';
export type SchemeOutcome = 'QUALIFIES' | 'MAY_QUALIFY' | 'DOES_NOT_QUALIFY';

export interface RuleResult {
  ruleId: string;
  outcome: RuleOutcome;
}

export interface SchemeResult {
  schemeId: string;
  outcome: SchemeOutcome;
  ruleResults: RuleResult[];        // same order as scheme.rules
  failedRuleIds: string[];          // rule order
  missingFacts: DerivedFactKey[];   // unique, in CONFIRMATION_ORDER; empty unless MAY_QUALIFY
}
```

## 4. User-visible output contracts

Only these may be rendered or spoken. UI components receive them as props; they do not build
sentences.

```ts
export type PhraseKey = /* union defined in src/i18n/keys.ts, see conversation-flow.md §6 */ string;

export interface SpokenLine {
  key: PhraseKey;
  lang: Lang;
  text: string;                 // final string after template fill
  params: PhraseParams;          // D33: template values, so the UI can show the English gloss
  fallbackLanguageUsed: boolean;
}

export interface FactsTableRow {
  fact: FactKey;
  status: FactStatus;
  heard: string | null;         // display string of what speech/typing produced
  confirmed: string | null;     // display string of the direct answer
  overridden: boolean;          // true if confirmed differs from heard
}

export interface ResultCard {
  schemeId: string;
  schemeName: string;           // localized
  outcome: SchemeOutcome;
  headline: SpokenLine;         // result_qualifies | result_may | result_not
  matchedRules: RuleLine[];     // rules that passed
  failedRules: RuleLine[];
  unknownRules: RuleLine[];     // D32: rules not checkable yet (MAY_QUALIFY)
  // RuleLine = { id; description; fact: FactKey; value: string | null }  (value = her confirmed answer, D32)
  missingFacts: DerivedFactKey[];
  documents: string[];
  office: string;
  sourceUrl: string;            // may be the placeholder
  dataStatus: DataStatus;       // card MUST show a "SAMPLE data" badge when SAMPLE
  lastChecked: string | null;
}

export interface SmsPreview {
  lang: Lang;
  text: string;                 // composed from phrase bank + ResultCards, deterministic
  charCount: number;
  encoding: 'GSM-7' | 'UNICODE'; // UNICODE if any non-GSM char (Telugu/Hindi always)
  segments: number;             // 160/153 for GSM-7, 70/67 for UNICODE
  sent: false;                  // literal false. The preview NEVER sends.
}
```

SMS content (in order): greeting line, one line per scheme `<name>: <outcome word> (<ruleIds>)`,
documents (deduplicated), office, source link or placeholder, helpline placeholder, "data is
SAMPLE" line when any scheme is SAMPLE. Max 3 segments; if longer, drop documents first, then
rule IDs, and flag `truncated` in the log.

## 5. Conversation types (summary — full detail in `conversation-flow.md`)

```ts
// src/domain/outputs.ts
export type StateName =
  | 'GREETING' | 'DESCRIBE' | 'CONFIRM_FACT' | 'READBACK' | 'RESULTS'   // READBACK: D45
  | 'SMS_OFFER' | 'SMS_PREVIEW' | 'CLOSED';

// src/conversation/state.ts

export interface SessionState {
  state: StateName;
  lang: Lang;                         // language of the last user utterance
  facts: Facts;
  factQueue: FactKey[];               // facts still to confirm, in CONFIRMATION_ORDER
  currentFact: FactKey | null;
  consecutiveFailures: number;        // see conversation-flow.md §5
  helplineOffered: boolean;
  skipped: FactKey[];                 // facts the user said she does not know
  askedMissing: FactKey[];            // facts already re-asked via ask_missing (once each)
  results: SchemeResult[] | null;
  closedReason: 'opt_out' | 'finished' | null;
  heard: ExtractedFacts;              // D31: extracted values, kept for the facts table
  awaitingAgesFor: number | null;     // D42: children count given without ages, while their ages are asked
  readbackDone: boolean;              // D45: the read-back runs once per call
  readbackCorrections: number;        // D45: corrections made at the read-back (capped)
  langCandidate: LangCandidate | null; // D58: another script heard that has not switched the language yet
}

// src/conversation/language.ts
export interface LangCandidate { lang: Lang; turns: number }

// src/conversation/turn.ts: what the reducer is given besides the state and the event
export type Channel = 'web' | 'call';
export interface MachineContext {
  schemes: readonly Scheme[];
  extractor: Extractor;
  lexicon: Lexicon;
  phrase: PhraseFn;
  channel: Channel;                   // D61: presentation only; domain and extraction never see it
}
```

## 6. Ports (interfaces)

```ts
// src/ports/speechInput.ts
export interface Transcript {
  text: string;                       // may be '' (treated as low confidence)
  confidence: number | null;          // 0..1, null = not provided by the engine
  lang: Lang | null;                  // recognition language used
  channel: 'speech' | 'typed';
}
export interface SpeechInput {
  isAvailable(): boolean;
  start(lang: Lang): void;
  stop(): void;
  onTranscript(cb: (t: Transcript) => void): void;
  onError(cb: (e: SpeechInputError) => void): void;
}
export type SpeechInputError = { kind: 'no_speech' | 'not_allowed' | 'unsupported' | 'network' | 'unknown' };

// src/ports/speechOutput.ts
export interface SpeechOutput {
  canSpeak(lang: Lang): boolean;
  speak(line: SpokenLine): Promise<void>;
  cancel(): void;
}

// src/ports/smsSender.ts
export interface SmsSender {
  prepare(preview: SmsPreview): void;      // v1 only displays it
}

// src/ports/logger.ts
export type LogEvent =
  | { type: 'state_change'; from: StateName; to: StateName }
  | { type: 'fact_status'; fact: FactKey; status: FactStatus }
  | { type: 'fact_overridden'; fact: FactKey }
  | { type: 'rule_decision'; schemeId: string; ruleId: string; outcome: RuleOutcome }
  | { type: 'scheme_result'; schemeId: string; outcome: SchemeOutcome }
  | { type: 'failure'; kind: 'low_confidence' | 'invalid_answer' | 'out_of_scope' }
  | { type: 'helpline_offered' }
  | { type: 'opt_out' }
  | { type: 'language'; lang: Lang }
  | { type: 'data_status'; schemeId: string; status: DataStatus }
  | { type: 'sms_truncated' };                       // D31
export interface Logger { log(e: LogEvent): void; events(): readonly LogEvent[] }
```

`LogEvent` deliberately has **no field that can hold a fact value, name, number or transcript**.
That is how "no PII in logs" is enforced by the type system.

```ts
// src/extraction/extractor.ts
export interface ExtractionResult {
  facts: Partial<{ [K in FactKey]: FactValueMap[K] }>;   // only what was found
  schemeKeywordFound: boolean;                           // for out-of-scope detection
  lang: Lang;
}
export interface Extractor {
  extract(text: string, hintLang: Lang): ExtractionResult;   // sync, pure, deterministic
}
```

Extraction output is always stored with `status: 'heard'`. It can never produce `confirmed`.

```ts
// src/extraction/extractor.ts  (key-gated adapter, optional; see architecture.md)
export interface AsyncExtractor {
  extractAsync(text: string, hintLang: Lang, signal: AbortSignal): Promise<ExtractionResult>;
}
```

`ExtractionResultSchema` (zod) validates any `ExtractionResult` from outside the app. It rejects
unknown keys, free text, and values outside the ranges in §1.

## 7. Call contract (D46, D61; zod in `src/conversation/callContract.ts`)

The call channel adds no new user-visible output: the agent speaks `SpokenLine`s and the page
shows the same `FactsTableRow`, `ResultCard` and `SmsPreview`. The wire shapes are:

```ts
type CallLine = { key: PhraseKey; lang: Lang; text: string; clip: string | null };   // a SpokenLine plus an approved clip
type CallView = {
  lang: Lang; state: StateName; currentFact: FactKey | null; skipped: FactKey[];
  facts: FactsTableRow[]; results: ResultCard[] | null; sms: SmsPreview | null;
  lines: CallLine[];                                                                // this turn's captions
};
type CallMessage = { kind: 'view'; view: CallView } | { kind: 'unavailable' };      // topic 'bharosa.view'
type TypedMessage = { text: string };                                                // topic 'bharosa.typed'
```

`TurnRequest` / `TurnResponse` (the `/turn` HTTP body) are listed in `docs/voice-call.md`.
