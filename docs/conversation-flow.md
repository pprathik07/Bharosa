# Conversation flow

Location: `src/conversation/`. The machine is a **pure reducer**:

```ts
reduce(state: SessionState, event: SessionEvent, ctx: MachineContext)
  : { state: SessionState; effects: Effect[] }
```

`MachineContext = { schemes; extractor; lexicon; phrase; channel: 'web' | 'call' }`
(D56, D61: the web app speaks a one-line summary, the call speaks one plain line per scheme).
The channel changes presentation only; the verdicts are the same (`tests/conversation/channels.test.ts`).
No I/O inside. No `Date`, no `Math.random`.

## 1. Events and effects

```ts
export type SessionEvent =
  | { type: 'SESSION_START' }
  | { type: 'USER_TRANSCRIPT'; transcript: Transcript; extraction?: ExtractionResult } // voice or typed; extraction only if a model extractor ran
  | { type: 'USER_ERROR'; error: SpeechInputError }           // recogniser failure
  | { type: 'REOPEN_FACT'; fact: FactKey }                     // D33: "Say again" / tap a confirmed fact
  | { type: 'NO_REPLY' };                                      // D45: silence after a question (call timer)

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
| `READBACK` | reading back the confirmed values; waiting for a correction by value or "go ahead" (D45) | last deciding fact answered, first pass only |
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

`USER_ERROR` (`no_speech`, `network`, etc.) is treated as a failed turn of kind `low_confidence`,
except `no_speech` in `READBACK`, which means "no correction" (D45). `NO_REPLY` is the same:
"no correction" in `READBACK`, a `low_confidence` turn anywhere else.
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
   `HELPLINE-PLACEHOLDER`). Stay `DESCRIBE`. **On a call** (D113) there is no such reply: an
   opening with nothing heard (a bare "Okay"; a filler alone is still low confidence) goes on to step 3 with no facts, so the first
   question is asked at once and she is never asked to describe again.
3. Otherwise store extracted facts as `heard`. Set
   `factQueue = requiredFacts(schemes)` (all deciding facts, in `CONFIRMATION_ORDER`),
   `currentFact = factQueue[0]`. Effects: `SHOW_FACTS`, `SPEAK ask_<fact>`.
   Next state `CONFIRM_FACT`.

Note: **every** deciding fact is asked, even ones she already mentioned. A fact becomes
`confirmed` only through a direct answer. Questions are **neutral**: they do not repeat the
heard value (repeating it invites a bare "yes").

### CONFIRM_FACT
Let `f = currentFact`. Parse with `parseAnswer(f, text, lexicon, known)` → one of:

| Result | Reaction |
|---|---|
| `{ kind: 'value', value }` | store as `confirmed`, source `direct_answer`; if a `heard` value existed and differs → `LOG fact_overridden`; pop queue; `SHOW_FACTS`; reset failures; if queue non-empty → `SPEAK ask_<next>` (stay), else evaluate (below) |
| `{ kind: 'skip' }` (don't know / తెలియదు / पता नहीं / skip) | leave `missing`, add to `skipped`, speak `skip_ack`, pop queue, continue as above; **not** a failure |
| `{ kind: 'invalid' }` (incl. bare yes/no/ok/అవును/లేదు/हाँ/नहीं, ambiguous, out-of-range) | failure `invalid_answer`; speak `reask_value` then the same `ask_<f>` again; stay |

**Queue empty:** on the first pass (`readbackDone === false`) go to `READBACK` (below). After a
follow-up (`ask_missing`) or a change at the SMS offer, evaluate at once.

### READBACK (D45, full spec in `docs/readback-spec.md`)
Entered with `readback_intro`, one `readback_line` per deciding fact, `readback_prompt`.
- a fact's name + a value → stored as **confirmed** (direct answer), `revised_ack`, prompt again;
  at most 3 corrections, then `readback_limit` and evaluate;
- children's name with a count but no ages → the ages sub-loop in `CONFIRM_FACT`, then read back again;
- yes / ok / "go ahead" / `NO_REPLY` → evaluate (confirms nothing new);
- bare "no" / "wrong" / a bare number → `readback_which`;
- an owner-supplied go-ahead phrase anywhere in the reply ("అంతా సరిగానే ఉంది", "next"), not negated, and with no correction in the same reply → results, nothing new confirmed (D97);
- an unclear reply → a re-ask, then the short `readback_retry`, not the whole prompt again (D98);
- anything else → failure `invalid_answer`, `reask_rephrase`, prompt again;
- "repeat" → read everything back again.

**Evaluate:** run `evaluateAll`. Effects: `LOG rule_decision` per rule and `LOG scheme_result`
per scheme, `SHOW_RESULTS` (cards), then speak the results (§7). If any scheme is `MAY_QUALIFY`,
take the first missing fact (in `CONFIRMATION_ORDER`) that is not yet in `askedMissing`: speak
`ask_missing`, add it to `askedMissing`, and go back to `CONFIRM_FACT` with
`factQueue = [thatFact]`; after it is answered (or skipped again), re-evaluate. Each fact is
re-asked **at most once**. If every missing fact is already in `askedMissing`, go on.
Next state `RESULTS`, then immediately `SMS_OFFER` (speak `sms_offer`).

### RESULTS / SMS_OFFER (and CLARIFY, D56)
First, CLARIFY intents (lexicon groups, any language), each followed by `sms_offer` again:
- `documents` ("documents", "papers", "office", "పత్రాలు", "कागज़") → one `clarify_docs`
  line per scheme that is Qualifies or May qualify; `clarify_none` if there is none;
- `why` ("why", "ఎందుకు", "क्यों") → the headline of each scheme that is not Qualifies (it names the
  failed rule or the missing fact), or every headline if all qualify;
- `repeat` → the results again.

Then parse the reply as yes / no (lexicon `yes`, `no`; **here** a plain yes is fine — this is not a
deciding fact):
- yes → build `SmsPreview` (§8), effects `SHOW_SMS`, `SPEAK sms_shown`, `SPEAK goodbye`,
  state `CLOSED`, `closedReason = 'finished'`.
- no → `SPEAK goodbye`, `CLOSED`, `finished`.
- anything else → failure `invalid_answer`, repeat `sms_offer`.
- "repeat" (lexicon `repeat`: `repeat`, `మళ్ళీ చెప్పండి`, `दोहराओ`) → re-emit results and offer.

### CLOSED
Ignores everything. Returns the same state and no effects.

## 7. How results are spoken

- **Web app (`channel: 'web'`, D43):** one line, `results_summary` ("You meet the written
  rules for N of 5 schemes; the details are on screen; sample rules"). The cards carry every
  verdict, rule, document and source.
- **Call (`channel: 'call'`, D56 as amended by D61 and D123):** first the same `results_summary`
  line as the web app, then one plain line for each scheme she qualifies or may qualify for, in order
  (`call_result_qualifies` with her stated values through `call_reason`, `call_result_may` with the
  missing fact). Schemes she does not qualify for are not read out; their cards stay on screen and
  "why" reads them with `call_result_not`. `sample_notice` is not said separately (`results_summary`
  already says the rules are samples). **No rule IDs are spoken**; they stay on the cards and in the SMS. Documents and office only on request
  (CLARIFY); "why" uses the same plain line. The helpline offer and out-of-scope replies use
  `call_helpline_offer` (an opening with nothing heard goes to the first question, D113), so a placeholder is never spoken.

Sentences stay under 20 words. No model generates anything here: the text is
`phrase(key, lang, params)`.

## 7a. Smoothing after the reducer (D94, D95)

`smoothEffects` (`src/conversation/smoothLines.ts`) runs on the reducer's effects in both channels before
anything is spoken; the reducer never sees it. After a turn that confirmed a fact by her value, a short
acknowledgement (`ack_thanks`, `ack_got_it`, `ack_okay`, rotated by fact, never a value) goes before the next
question or the read-back intro, in languages listed in `ACK_LANGS` (English until the owner words te/hi).
Each `readback_line` becomes a per-fact sentence (`readback_age` "You are 39 years old.", …); te/hi keep
today's "name: value" text. On the call, the turn service joins an acknowledgement and the line after it
into one `CallLine` unless that line has an approved clip (D95).

## 8. SMS preview

Built by `buildSmsPreview(cards, lang)` as specified in `data-model.md` §4. Deterministic. It
never sends. `sent` is the literal `false`.

## 9. Phrase bank (`src/i18n/`)

`PhraseKey` is a union type in `keys.ts`. `phrase(key, lang, params): SpokenLine` looks up
`PHRASES[lang][key]`, falls back to English if missing (`fallbackLanguageUsed = true`), and
fills `{placeholders}`. A test fails if any key is missing in `en`, `te` or `hi` (Hindi is
complete, D40).

| Key | English (canonical) | Telugu — **DRAFT, needs native review** |
|---|---|---|
| `greeting` | Hello, I am Bharosa, an AI helper, not a person. Please tell me about your family and your work. | నమస్కారం, నేను భరోసా. నేను ఒక AI సహాయకుడిని, మనిషిని కాను. మీ కుటుంబం గురించి, మీరు చేసే పని గురించి చెప్పండి. |
| `ask_age` | How old are you? Say the number. | మీ వయసు ఎంత? సంఖ్య చెప్పండి. |
| `ask_maritalStatus` | What is your marital status? Say it in your own words. (D52: no options named) | మీ వివాహ పరిస్థితి ఏమిటి? మీ మాటల్లో చెప్పండి. (DRAFT) |
| `ask_children` | How many children do you have, and how old is each? | మీకు ఎంతమంది పిల్లలు ఉన్నారు, ఒక్కొక్కరి వయసు ఎంత? |
| `ask_landAcres` | How many acres of land do you own? Say zero if none. | మీకు ఎన్ని ఎకరాల భూమి ఉంది? లేకపోతే సున్నా అని చెప్పండి. |
| `ask_monthlyIncome` | What is your monthly income? Say the number. | మీ నెల ఆదాయం ఎంత? సంఖ్య చెప్పండి. |
| `ask_rationCard` | Say "I have a ration card" or "I don't have one". | "నా దగ్గర రేషన్ కార్డు ఉంది" లేదా "నా దగ్గర లేదు" అని చెప్పండి. |
| `reask_value` | Just the answer itself, please. (D93) | దయచేసి విలువ చెప్పండి, కేవలం అవును అంటే చాలదు. |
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

`parseAnswer(fact: FactKey, text: string, lexicon: Lexicon, known: KnownChildren | null = null): ParseResult`
(`value` | `skip` | `invalid`). Pure. All number handling goes through
`extraction/numbers.ts`. Lexicons come from `data/lexicon/*.json`.

| Fact | Accepts | Rejects (`invalid`) |
|---|---|---|
| `age` | exactly one integer 1..120 (digits or number words in te/hi/en); 0 is never her age (D69) | none found, >1 distinct numbers, out of range |
| `maritalStatus` | exactly one class from the lexicon: widowed / married / separated / divorced / single, in her own words (D52) | none (→ "say it another way", never the nearest class) or more than one class |
| `children` | count `n` followed by exactly `n` ages (0..60, D43), or a "none" word → `{count:0, ages:[]}`; counts by kind add up ("two sons and a daughter" = 3), "twins" = 2, "8 months" = 0 (D52) | ages count ≠ n, grandchildren (`reask_own_children`), no numbers |
| `landAcres` | one number (decimals allowed), acres plus guntas (40 guntas = 1 acre, D52), or a "zero/none" word → 0 | none found, >1 numbers |
| `monthlyIncome` | one amount; handles `thousand / వేలు / हज़ार`, `lakh / లక్ష / लाख`, `hundred / వంద / सौ`, digits | none found, >1 amounts |
| `rationCard` | an utterance containing a phrase from lexicon `rationCard.has` (true: incl. white / food-security / Antyodaya card) or `rationCard.hasNot` (false: incl. "applied, not received") | **bare** yes/no/ok/అవును/లేదు/हाँ/नहीं, both polarities, neither, another card named (`reask_not_ration`) |
| `age` (extra, D52) | a number said about another person (husband, son, …) is dropped first | a birth year (`reask_age_years`) |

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

## 12. Call stages (DoD 4)

| Stage | State | She says | Bharosa says / shows |
|---|---|---|---|
| Connect | — | joins the room | (call only) `call_disclosure`: automated simulation, sample rules |
| Greeting | `GREETING` → `DESCRIBE` | — | `greeting`: an AI, not a person; tell me about your family and work |
| Describe | `DESCRIBE` | her situation, any language | facts table shows what was **heard** |
| Confirm | `CONFIRM_FACT` ×N | each value, in her words | one neutral question per deciding fact; children's ages sub-loop |
| Read-back | `READBACK` | a correction by value, or "go ahead" / silence | what was noted; `revised_ack` per correction |
| Results | `RESULTS` | — | one plain line per scheme with the deciding rule in words and her stated value, no rule IDs (call, §7, D61) / one-line summary + cards with rule IDs (web) |
| Follow-up | `CONFIRM_FACT` | the missing value, or "don't know" | `ask_missing` once per missing fact, then results again |
| Clarify | `SMS_OFFER` | "documents", "why", "repeat" | `clarify_docs` (`clarify_docs_sample` for a SAMPLE scheme, D60), headlines, results again |
| SMS | `SMS_OFFER` → `SMS_PREVIEW` | yes / no | preview shown, never sent |
| Close | `CLOSED` | — | `goodbye`; the agent leaves the room |

Any stage: opt-out closes at once; two unclear turns offer typing and the helpline; on the call,
silence re-prompts once and closes politely on the second, and the time cap closes with
`call_time_up` (D51).
