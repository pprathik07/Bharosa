# Conversation flow

Location: `src/conversation/`. The machine is a **pure reducer**:

```ts
reduce(state: SessionState, event: SessionEvent, ctx: MachineContext)
  : { state: SessionState; effects: Effect[] }
```

`MachineContext = { schemes: Scheme[]; extractor: Extractor; phrase: PhraseFn }`.
No I/O inside. No `Date`, no `Math.random`.

## 1. Events and effects

```ts
export type SessionEvent =
  | { type: 'SESSION_START' }
  | { type: 'USER_TRANSCRIPT'; transcript: Transcript; extraction?: ExtractionResult } // voice or typed; extraction only if a model extractor ran
  | { type: 'USER_ERROR'; error: SpeechInputError }           // recogniser failure
  | { type: 'REOPEN_FACT'; fact: FactKey };                    // D33: "Say again" / tap a confirmed fact

export type Effect =
  | { type: 'SPEAK'; line: SpokenLine }
  | { type: 'SHOW_FACTS'; rows: FactsTableRow[] }
  | { type: 'SHOW_RESULTS'; cards: ResultCard[] }
  | { type: 'SHOW_SMS'; preview: SmsPreview }
  | { type: 'SHOW_INPUT_HELP' }          // emphasise typed box + helpline
  | { type: 'LOG'; event: LogEvent }
  | { type: 'STOP_LISTENING' };
```

`SessionState` is defined in `data-model.md` §5. It includes `skipped` (facts the user said
she does not know) and `askedMissing` (facts already re-asked once via `ask_missing`).

## 2. States

| State | Meaning | Entered by |
|---|---|---|
| `GREETING` | initial, nothing said yet | session creation |
| `DESCRIBE` | waiting for the free-speech description | `SESSION_START` |
| `CONFIRM_FACT` | asking one deciding fact; waiting for a value | description understood, or a missing fact requested |
| `RESULTS` | results computed and shown | queue empty |
| `SMS_OFFER` | asked whether to show the SMS summary | results spoken |
| `SMS_PREVIEW` | preview displayed | user accepted |
| `CLOSED` | terminal; ignores all further events | opt-out, finished |

`CLOSED` is reachable from every state (opt-out), and from `SMS_OFFER`/`SMS_PREVIEW` normally. No
state can trap the user: every state has a defined reaction to every event type.

## 3. Global guards (run on every `USER_TRANSCRIPT`, in this order, in every state except CLOSED)

1. **Opt-out.** If `isOptOut(text)` → state `CLOSED`, `closedReason = 'opt_out'`; effects:
   `LOG opt_out`, `SPEAK opt_out_ack`, `STOP_LISTENING`. Runs **before** the confidence check:
   an unclear utterance containing a stop word still stops the session.
   Opt-out phrases (whole-token match, case-insensitive, in `data/lexicon/*.json`):
   `stop`, `వద్దు`, `ఆపండి`, `मत करो`, `रुको`, `बंद करो`. A bare `stop` inside a longer negated
   phrase ("don't stop") must NOT trigger (negation guard; add a test).
2. **Low confidence.** If `channel === 'speech'` and (`text.trim() === ''` or
   `0 < confidence < 0.6`) → failure of kind `low_confidence` (§5), speak `low_confidence`, stay.
   `confidence === null` or `0` means "engine did not provide one": **not** low (only the empty
   transcript test applies). Typed input never triggers this guard.
3. **Language.** Detect language of the text (§4). If it changed, `LOG language`.
4. **State handler** (§6).

`USER_ERROR` (`no_speech`, `network`, etc.) is treated as a failed turn of kind `low_confidence`.
`not_allowed` / `unsupported` also emit `SHOW_INPUT_HELP` (typed fallback) and do not count as a
failure.

## 4. Language detection (`language.ts`)

Count letters by Unicode block in the utterance: Telugu `U+0C00–U+0C7F`, Devanagari
`U+0900–U+097F`, Latin `A–Z a–z`. The majority script wins: Telugu→`te`, Devanagari→`hi`,
Latin→`en`. If there are no letters (digits only) or a tie, **keep the previous language**.
The reply language (`SpokenLine.lang`) is always `state.lang` after this step. Initial language
is the UI language selector value (default `te`). Never mix scripts within one sentence except
rule IDs (`R1`), digits and URLs.

## 5. Failures (one counter, one rule)

`consecutiveFailures` increases by 1 on: low confidence, invalid direct answer (incl. bare
"yes"), out-of-scope description, unparseable SMS reply. It resets to 0 on any successful turn
(fact confirmed, description understood, SMS answered, skip accepted).

When it reaches **2** and `helplineOffered` is false (or after 2 *more* failures since the last
offer): effects `SPEAK helpline_offer`, `SHOW_INPUT_HELP`, `LOG helpline_offered`;
set `helplineOffered = true`; `consecutiveFailures = 0`. The session continues; it never closes
because of failures.

## 6. State handlers

### GREETING → DESCRIBE
Event `SESSION_START`: speak `greeting` (says it is an AI, asks her to describe family and
work). Next state `DESCRIBE`.

### DESCRIBE
On a transcript that passed the guards:
1. Use `event.extraction` if present, otherwise `extractor.extract(text, state.lang)`.
2. If no facts found **and** `schemeKeywordFound === false` → **out of scope**: failure
   `out_of_scope`, speak `out_of_scope` (names what the app can help with and gives
   `HELPLINE-PLACEHOLDER`). Stay `DESCRIBE`.
3. Otherwise store extracted facts as `heard`. Set
   `factQueue = requiredFacts(schemes)` (all deciding facts, in `CONFIRMATION_ORDER`),
   `currentFact = factQueue[0]`. Effects: `SHOW_FACTS`, `SPEAK ask_<fact>`.
   Next state `CONFIRM_FACT`.

Note: **every** deciding fact is asked, even ones she already mentioned. A fact becomes
`confirmed` only through a direct answer. Questions are **neutral**: they do not repeat the
heard value (repeating it invites a bare "yes").

### CONFIRM_FACT
Let `f = currentFact`. Parse with `parseAnswer(f, text, lang)` → one of:

| Result | Reaction |
|---|---|
| `{ kind: 'value', value }` | store as `confirmed`, source `direct_answer`; if a `heard` value existed and differs → `LOG fact_overridden`; pop queue; `SHOW_FACTS`; reset failures; if queue non-empty → `SPEAK ask_<next>` (stay), else evaluate (below) |
| `{ kind: 'skip' }` (don't know / తెలియదు / पता नहीं / skip) | leave `missing`, add to `skipped`, speak `skip_ack`, pop queue, continue as above; **not** a failure |
| `{ kind: 'invalid' }` (incl. bare yes/no/ok/అవును/లేదు/हाँ/नहीं, ambiguous, out-of-range) | failure `invalid_answer`; speak `reask_value` then the same `ask_<f>` again; stay |

**Evaluate:** run `evaluateAll`. Effects: `LOG rule_decision` per rule and `LOG scheme_result`
per scheme, `SHOW_RESULTS` (cards), then speak the results (§7). If any scheme is `MAY_QUALIFY`,
take the first missing fact (in `CONFIRMATION_ORDER`) that is not yet in `askedMissing`: speak
`ask_missing`, add it to `askedMissing`, and go back to `CONFIRM_FACT` with
`factQueue = [thatFact]`; after it is answered (or skipped again), re-evaluate. Each fact is
re-asked **at most once**. If every missing fact is already in `askedMissing`, go on.
Next state `RESULTS`, then immediately `SMS_OFFER` (speak `sms_offer`).

### RESULTS / SMS_OFFER
Parse the reply as yes / no (lexicon `yes`, `no`; **here** a plain yes is fine — this is not a
deciding fact):
- yes → build `SmsPreview` (§8), effects `SHOW_SMS`, `SPEAK sms_shown`, `SPEAK goodbye`,
  state `CLOSED`, `closedReason = 'finished'`.
- no → `SPEAK goodbye`, `CLOSED`, `finished`.
- anything else → failure `invalid_answer`, repeat `sms_offer`.
- "repeat" (lexicon `repeat`: `repeat`, `మళ్ళీ చెప్పండి`, `दोहराओ`) → re-emit results and offer.

### CLOSED
Ignores everything. Returns the same state and no effects.

## 7. How results are spoken

For each `SchemeResult`, in scheme order, speak exactly one headline line plus, for
`QUALIFIES`, nothing more; for `DOES_NOT_QUALIFY` the first failed rule; for `MAY_QUALIFY` the
first missing fact. Then once: `docs_office` for schemes that are `QUALIFIES` or `MAY_QUALIFY`.
Then `sample_notice` if any scheme has `status === 'SAMPLE'`. Sentences stay under 20 words.
The model/LLM generates nothing here: the text is `phrase(key, lang, params)`.

## 8. SMS preview

Built by `buildSmsPreview(cards, lang)` as specified in `data-model.md` §4. Deterministic. It
never sends. `sent` is the literal `false`.

## 9. Phrase bank (`src/i18n/`)

`PhraseKey` is a union type in `keys.ts`. `phrase(key, lang, params): SpokenLine` looks up
`PHRASES[lang][key]`, falls back to English if missing (`fallbackLanguageUsed = true`), and
fills `{placeholders}`. A test fails if any key is missing in `en` or `te`. Hindi is optional
in v1 (D3).

| Key | English (canonical) | Telugu — **DRAFT, needs native review** |
|---|---|---|
| `greeting` | Hello, I am Bharosa, an AI helper, not a person. Please tell me about your family and your work. | నమస్కారం, నేను భరోసా. నేను ఒక AI సహాయకుడిని, మనిషిని కాను. మీ కుటుంబం గురించి, మీరు చేసే పని గురించి చెప్పండి. |
| `ask_age` | How old are you? Say the number. | మీ వయసు ఎంత? సంఖ్య చెప్పండి. |
| `ask_maritalStatus` | Are you widowed, married or single? Say one word. | మీరు వితంతువా, వివాహితా, లేదా అవివాహితా? ఒక్క మాట చెప్పండి. |
| `ask_children` | How many children do you have, and how old is each? | మీకు ఎంతమంది పిల్లలు ఉన్నారు, ఒక్కొక్కరి వయసు ఎంత? |
| `ask_landAcres` | How many acres of land do you own? Say zero if none. | మీకు ఎన్ని ఎకరాల భూమి ఉంది? లేకపోతే సున్నా అని చెప్పండి. |
| `ask_monthlyIncome` | What is your monthly income? Say the number. | మీ నెల ఆదాయం ఎంత? సంఖ్య చెప్పండి. |
| `ask_rationCard` | Say "I have a ration card" or "I don't have one". | "నా దగ్గర రేషన్ కార్డు ఉంది" లేదా "నా దగ్గర లేదు" అని చెప్పండి. |
| `reask_value` | Please say the value, not just yes. | దయచేసి విలువ చెప్పండి, కేవలం అవును అంటే చాలదు. |
| `low_confidence` | Sorry, I could not hear that. Please say it again. | క్షమించండి, నాకు వినబడలేదు. దయచేసి మళ్ళీ చెప్పండి. |
| `helpline_offer` | You can also type your answer, or call {helpline}. | మీరు టైప్ చేసి కూడా చెప్పవచ్చు, లేదా {helpline} కి కాల్ చేయండి. |
| `out_of_scope` | I can help with welfare schemes such as pension, scholarship and ration card. Please tell me about your family. For a person, call {helpline}. | (author + review) |
| `skip_ack` | That is fine. We can come back to it. | (author + review) |
| `result_qualifies` | {schemeName}: you meet all the written rules ({ruleIds}). The office makes the final decision. | (author + review) |
| `result_may` | {schemeName}: you may qualify. I still need your {factName} to check rule {ruleId}. | (author + review) |
| `result_not` | {schemeName}: you do not meet rule {ruleId}: {ruleDescription}. | (author + review) |
| `ask_missing` | To check {schemeName}, please tell me your {factName}. | (author + review) |
| `docs_office` | Documents needed: {documents}. Nearest office: {office}. | (author + review) |
| `sample_notice` | This demo uses sample rules, not official ones. | (author + review) |
| `sms_offer` | Shall I show you a text message summary? Say yes or no. | (author + review) |
| `sms_shown` | Here is the summary. In real use it would be sent to your phone. | (author + review) |
| `opt_out_ack` | Okay, I am stopping now. Thank you. | సరే, ఆపేస్తున్నాను. ధన్యవాదాలు. |
| `goodbye` | Thank you. Goodbye. | ధన్యవాదాలు. సెలవు. |
| `fact_age` … `fact_rationCard` | age, marital status, children, land, monthly income, ration card | (author + review) |

Every Telugu string above marked DRAFT must be reviewed by a Telugu speaker before the demo
is recorded. The dev must not "improve" Telugu wording on its own.

**Numbers in speech (D8):** read-back numbers are spoken as digits in `te`/`hi` and as words in
`en` in v1; they are always shown as digits on screen.

## 10. Parsing direct answers (`confirmAnswer.ts`)

`parseAnswer(fact: FactKey, text: string, lang: Lang): ParseResult`
(`value` | `skip` | `invalid`). Pure. All number handling goes through
`extraction/numbers.ts`. Lexicons come from `data/lexicon/*.json`.

| Fact | Accepts | Rejects (`invalid`) |
|---|---|---|
| `age` | exactly one integer 0..120 (digits or number words in te/hi/en) | none found, >1 distinct numbers, out of range |
| `maritalStatus` | exactly one class from the lexicon: widowed / married / single | none or more than one class |
| `children` | count `n` followed by exactly `n` ages (0..25), or a "none" word → `{count:0, ages:[]}` | ages count ≠ n, only ages, no numbers |
| `landAcres` | one number (decimals allowed) or a "zero/none" word → 0 | none found, >1 numbers |
| `monthlyIncome` | one amount; handles `thousand / వేలు / हज़ार`, `lakh / లక్ష / लाख`, `hundred / వంద / सौ`, digits | none found, >1 amounts |
| `rationCard` | an utterance containing a phrase from lexicon `rationCard.has` (true) or `rationCard.hasNot` (false) | **bare** yes/no/ok/అవును/లేదు/हाँ/नहीं, both polarities present, neither present |

`skip` is recognised first for every fact via lexicon `dontKnow`. A bare "yes" is never a value
for any fact.

## 10a. Messy real-world speech (D34)

Applied by `parseAnswer` and the extractor before anything else; every value is still one she stated.

| Input | Rule |
|---|---|
| Fillers (`um`, `uh`, `हम्म`) | Dropped from the token stream, so `thirty umm five` is 35 and `umm yes` is still a bare yes. |
| Self-correction (`actually`, `no wait`, `sorry`, `i mean`, `కాదు`, `అంటే`, `नहीं नहीं`, `matlab`) | The words after the **last** correction are tried first; if they hold no valid value, the whole answer is used. |
| Romanized Hindi/Telugu (`aath hazaar`, `vitantuvu`, `do bachche`) | In the lexicons. `do` is not a number before `not`, `you`, `i`, … (`numbers.notBefore`). |
| Revising another fact (`actually, change my age to 40`) | Needs a revision cue **and** exactly one other fact's name **and** a value after it. In `CONFIRM_FACT`: store it, `SPEAK revised_ack`, ask the open question again (a later queued fact is dropped from the queue). In `RESULTS`/`SMS_OFFER`: store it, re-evaluate. |
| `REOPEN_FACT` | Allowed in `CONFIRM_FACT`, `RESULTS`, `SMS_OFFER` for a deciding fact: that question is asked now, then the remaining queue. The old value stays until the new answer replaces it. Ignored elsewhere. |

A correction is flagged (`fact_overridden`, "was X → now Y") only when the direct answer **contradicts**
what was heard; adding children's ages to a heard count is not a correction.

## 11. Demo sample sentences (UI one-click buttons)

- te: `మా ఆయన చనిపోయి ఏడాది అయింది, ఇద్దరు పిల్లలు, ఇళ్లలో పని చేస్తాను`
- en: `My husband passed away last year, I have two children, I work in people's homes`

Both must extract: `maritalStatus: widowed`, `children.count: 2`, `occupation` (present), and
`schemeKeywordFound` may be false — facts alone are enough to proceed.
