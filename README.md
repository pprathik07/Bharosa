# Bharosa · భరోసా

**A voice-first welfare-scheme checker for people who cannot fill a form.**
A caller describes her family by voice (Telugu, English, Hindi, or a mix). Bharosa
confirms each deciding fact by having her **say its value**, then **ordinary code checks written scheme
rules** and shows *Qualifies / May qualify / Does not qualify*, each with the rule, what she said, and
the source, plus a text-message summary. **No AI decides eligibility.**

> Track: **Civic services**. Built for *India Runs on Voice* (Scaler × Wispr Flow), Round 2.

## Run it: no keys, no `.env`

**Docker (what evaluators run):**

```bash
docker compose up --build
# then open http://localhost:8080
```

**Node 20+:**

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # full suite (500+ tests), offline, no keys
```

No API key is needed for anything. The app shows a **"Basic mode · no API key needed"** badge.
Voice uses the browser's own speech engine, and understanding and eligibility use written rules in
code. The Docker build runs the full test suite before it serves the app.

**Optional AI extraction (`npm run dev` only).** Put `GEMINI_API_KEY=…` (free tier) or
`ANTHROPIC_API_KEY=…` in `.env` or `server/.env` (both git-ignored; see `server/.env.example`).
The badge then reads **"AI extraction on"**. Only her first free description goes to the model,
through a dev-server route, so the key never reaches the browser. The model must fill a fixed JSON
schema, every value is validated, and it can only mark facts as *heard*: each deciding fact is
still asked and confirmed by her own answer, and written rules decide. With no key, a slow reply
(over 4 s), or any error, the rule-based extractor is used alone. Docker never has a key.

The **`/tests`** page (http://localhost:8080/tests) runs the ten required cases in the browser:
**10/10**.

## What the demo is, and is not

- **Is:** a browser simulation of a phone call. You speak (or type), confirm each fact, and get
  results with a rule-by-rule trace and an SMS preview.
- **Is not:** a live phone line, and it sends no real SMS (the preview is marked "not sent").
  Scheme rules are **SAMPLE data**, not official Telangana criteria (see below).

## What it handles (the hard parts of real speech)

| Real-world speech | Example | What Bharosa does |
|---|---|---|
| Code-switching, mixed script | `నేను widow, 2 children, income 5000` | Understood (all lexicons are matched together) |
| Hinglish / Tenglish in Latin letters | `aath hazaar rupaye`, `vitantuvu`, `do bachche, 10 aur 7` | Understood |
| Self-correction in one breath | `35, actually 40` · `ఇద్దరు కాదు, ముగ్గురు` · `35 नहीं नहीं 40` | The value after the correction wins |
| Changing an earlier answer | `actually, change my age to 40` | Updates that fact, says so, re-checks |
| Filler sounds | `thirty umm five` | Fillers ignored |
| A polite "yes" | `yes` / `అవును` / `हाँ` | Rejected: she must say the value |
| A heard value that is wrong | heard "2 children", she says "3, aged 12, 9, 4" | Direct answer wins; shown as **was 2 → now 3** |
| Unclear speech, twice | recogniser confidence below 0.6 | Offers typing and the helpline |
| Off-topic question | "what is the weather" | Says what it can help with, gives the helpline |
| "Stop" | `stop` / `వద్దు` / `मत करो` | Ends the call at once |
| "Say that again" | `repeat` / `మళ్ళీ చెప్పండి` / `दोहराओ` | Repeats the open question; not counted as a failure |
| A word it does not know | `purple banana` | Asks her to say it another way |

Output is structured, never a transcript dump: a facts card (heard vs confirmed), one verdict card
per scheme (five SAMPLE schemes: widow pension, child scholarship, ration card, housing support,
skills training) with the rule trace, and an SMS summary sized by GSM-7/Unicode segments. A small
counter shows how many calls in this tab found at least one scheme (memory only).

## Browsers and speech

- **Chrome** (desktop or Android) for voice. Telugu recognition in browsers is uneven, so the
  **typed box, sample sentences and tap-to-answer chips are always there and give identical results.**
- Browsers without speech recognition (such as Firefox): the app says so and works fully by typing.
- **Privacy:** the page stores nothing and closing the tab clears everything. In Chrome, the
  microphone sends audio to Google's speech service to turn it into text. Logs hold only step names
  and rule results, never answers. With the optional keys, her first description (for extraction)
  and the reply text (for Telugu speech) are sent to Google's Gemini API; nothing is sent without a key.
- **Spoken replies:** the browser's own voice is used when the device has one (desktop Chrome has
  Hindi and English, not Telugu). With `GEMINI_API_KEY` set, `npm run dev` also speaks languages the
  device lacks (Telugu) using Gemini speech; each turn is one request and clips are cached, so a
  second run of the same call is instant. The free tier allows about 3 speech requests a minute and **10 a day**
  (roughly one Telugu call); a paid key removes that limit;
  when it is used up the reply is shown as text and the call carries on. With no voice at all the
  call card says so.
- **Wispr Flow:** Flow types into any text field, so dictating into the answer box takes the typed
  path, with the same filler removal and self-correction handling as speech.
- **Prototype controls** (clearly marked "not part of the product") play scripted callers through the
  same speech port, so a reviewer without a Telugu voice can still see the voice flow.

## Data status: SAMPLE vs VERIFIED

Every scheme in `data/schemes/telangana.json` is `"status": "SAMPLE"`. Its thresholds are
illustrative, and every result and the SMS carry a SAMPLE badge. To verify a scheme, a person checks
the official scheme page, then sets `status: "VERIFIED"`, `lastChecked` (ISO date) and an
`https://` `sourceUrl`. The loader rejects a VERIFIED scheme without them. **Every rule also has its
own `status`, `sourceUrl` and `lastVerifiedAt`**, because a government order can change one income
ceiling without touching the rest: a single rule can be re-verified, and a VERIFIED scheme is refused
while any of its rules is still SAMPLE. Unknown values stay `null` or placeholders. Phone numbers, offices and
URLs are placeholders (`HELPLINE-PLACEHOLDER`, `OFFICE-PLACEHOLDER`, `SOURCE-URL-PLACEHOLDER`). Nothing
is invented.

## Extending it (data, not code)

- **New scheme:** add an object to `data/schemes/<state>.json`. Rules are `fact op value`
  (e.g. `monthlyIncome lt 10000`). A rule on an existing fact needs no code: its question is added
  to the call automatically. A brand-new fact also needs a type, a question phrase and lexicon words.
- **New state:** add `data/schemes/<state>.json`.
- **New language:** add `src/i18n/<lang>.ts` (any phrase it lacks falls back to English, and the
  page says so) and
  `data/lexicon/<lang>.json`.

## How it is built

```mermaid
flowchart TD
  caller(("Caller"))

  subgraph app["Browser app"]
    input["Speech in<br/>browser mic · typing · Wispr Flow"]
    session["Session hook<br/>runs the reducer's effects<br/>app/hooks/useSession.ts"]
    reducer["Conversation reducer, pure<br/>conversation/machine.ts"]
    understand["Understand<br/>Telugu · Hindi · English word lists, numbers<br/>extraction/"]
    subgraph noai["No AI past this point: her answer and plain code"]
      confirm["Confirm by value<br/>a bare yes is refused<br/>conversation/confirmAnswer.ts"]
      rules["Eligibility rules, pure TypeScript<br/>domain/rules.ts"]
    end
    out["Verdicts with rule trace · SMS preview"]
    voice["Speech out<br/>browser voice"]
  end

  data[("Schemes and word lists<br/>data/*.json, checked with zod")]

  subgraph optional["Optional, needs a key · npm run dev only"]
    api["Dev-server routes<br/>server/apiPlugin.ts"]
    model{{"Gemini or Claude"}}
  end

  caller --> input --> session
  session -->|events| reducer
  reducer -->|first sentence| understand
  reducer -->|each answer| confirm --> rules
  data --> understand
  data --> rules
  reducer -->|effects| session
  session --> out --> caller
  session --> voice --> caller
  session -.->|first sentence| api
  api -.->|suggested facts, kept as heard| session
  voice -.->|Telugu reply clip| api
  api -.-> model

  classDef pure fill:#e6f4ea,stroke:#1d6b45,color:#0f2e1d
  classDef opt fill:#eef0fb,stroke:#2c2a7c,color:#1b1a4d,stroke-dasharray: 4 3
  class confirm,rules,reducer pure
  class api,model opt
```

The conversation reducer is pure: it takes an event and returns effects (speak, show results,
show the SMS), and the session hook carries them out. Speech, SMS and logging sit behind ports, so a
phone line can replace the browser later. Everything in the "No AI past this point" box is her own
answer and plain code: no model is involved in confirming a fact or deciding eligibility. The dashed parts exist only
when a key is set in `npm run dev`; the model can only suggest facts she is then asked to confirm,
and speak Telugu replies the device has no voice for. The layer rules are enforced by lint and by `tests/architecture.test.ts`.
Full design: [`docs/`](docs/): start with [`AGENTS.md`](AGENTS.md), then
[`docs/decisions.md`](docs/decisions.md).

## Provenance

The design draws on the author's earlier voice-agent work. All code in this repository was written
for this event. Telugu and Hindi are both complete (every line, scheme name and answer button), but the
wording is a draft pending review by native speakers.

On commit history: the work was built in phases during the hackathon, and on the final day the
local history was reorganised into one commit per phase (P0 to P5, then the final additions) before
the first push. That is why every commit carries the same date. No code predates the event.
