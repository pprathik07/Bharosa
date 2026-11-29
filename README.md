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

Output is structured, never a transcript dump: a facts card (heard vs confirmed), one verdict card
per scheme with the rule trace, and an SMS summary sized by GSM-7/Unicode segments.

## Browsers and speech

- **Chrome** (desktop or Android) for voice. Telugu recognition in browsers is uneven, so the
  **typed box, sample sentences and tap-to-answer chips are always there and give identical results.**
- Firefox and others have no speech recognition: the app says so and works fully by typing.
- **Privacy:** the page stores nothing and closing the tab clears everything. In Chrome, the
  microphone sends audio to Google's speech service to turn it into text. Logs hold only step names
  and rule results, never answers.
- **Wispr Flow:** Flow types into any text field, so dictating into the answer box takes the same
  path as typing, including filler removal and self-correction handling.
- **Prototype controls** (clearly marked "not part of the product") play scripted callers through the
  same speech port, so a reviewer without a Telugu voice can still see the voice flow.

## Data status: SAMPLE vs VERIFIED

Every scheme in `data/schemes/telangana.json` is `"status": "SAMPLE"`. Its thresholds are
illustrative, and every result and the SMS carry a SAMPLE badge. To verify a scheme, a person checks
the official scheme page, then sets `status: "VERIFIED"`, `lastChecked` (ISO date) and an
`https://` `sourceUrl`. The loader rejects a VERIFIED scheme without them. Phone numbers, offices and
URLs are placeholders (`HELPLINE-PLACEHOLDER`, `OFFICE-PLACEHOLDER`, `SOURCE-URL-PLACEHOLDER`). Nothing
is invented.

## Extending it (data, not code)

- **New scheme:** add an object to `data/schemes/<state>.json`. Rules are `fact op value`
  (e.g. `monthlyIncome lt 10000`). Questions for any new fact are asked automatically.
- **New state:** add `data/schemes/<state>.json`.
- **New language:** add `src/i18n/<lang>.ts` (a test fails if any phrase is missing) and
  `data/lexicon/<lang>.json`.

## How it is built

```
UI (React) ──events──► conversation reducer (pure) ──► domain rules (pure TypeScript)
     ▲                         │ effects                      ▲
     └──── ports: speech in/out, SMS, logger ◄────────────────┘   extraction: rule-based lexicons
```

The reducer is pure and returns effects. Speech, SMS and logging sit behind ports, so a phone line
can replace the browser later. The layer rules are enforced by lint and by `tests/architecture.test.ts`.
Full design: [`docs/`](docs/): start with [`AGENTS.md`](AGENTS.md), then
[`docs/decisions.md`](docs/decisions.md).

## Provenance

The design draws on the author's earlier voice-agent work. All code in this repository was written
for this event. Telugu and Hindi wording is a draft pending review by native speakers.
