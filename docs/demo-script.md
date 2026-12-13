# Demo video script (≤ 3:00, hook in the first 30 seconds)

Every line below was run against this build on 30 Nov 2026. Type each answer, or dictate it with
Wispr Flow into the answer box (same path). Say "simulated call" and "sample rules". Never say
"official", "live phone line" or "real SMS".

## Setup (2 minutes before recording)

- `npm run dev`, open http://localhost:5173 in **Chrome**, window at normal laptop size, light theme.
- Telugu replies: spoken only if the Gemini key still has speech quota (about 10 clips a day on the
  free tier). If not, Telugu replies appear as text, which is fine: say "replies are on screen".
  Hindi and English replies are spoken by Chrome's own voices, no key needed.
- Do one dry run of take 1, then **Start over** (top right) before recording.

## Take 1 · Hook in Telugu (0:00–0:35)

Page language: **తెలుగు** (default). Click **Start talking**.

| Type / say | Bharosa answers |
|---|---|
| `మా ఆయన చనిపోయారు, నా వయసు అరవై రెండు, monthly income మూడు వేలు` | మీ వయసు ఎంత? సంఖ్య చెప్పండి. (How old are you?) |
| `అవును` | దయచేసి విలువ చెప్పండి, కేవలం అవును అంటే చాలదు. (**Just the answer itself, please.**; the Telugu line awaits the owner's rewording, D93) |
| `అరవై రెండు` | marital status question; **I heard 62** card appears |
| `విధవ` | children question |
| `పిల్లలు లేరు` | land question |
| `భూమి లేదు` | income question (asked even though it was heard: every deciding fact is confirmed) |
| `మూడు వేలు` | ration-card question |
| `నా దగ్గర లేదు` | results |

Say over it: *"A polite yes never counts. She says the value, and written rules decide, naming each rule."*

Results to point at: **Widow pension: Qualifies** (R1, R2 you said 62, R3 you said ₹3,000), Ration card
Qualifies, Housing support Qualifies, Child scholarship Does not qualify (R1), Skills training Does not
qualify (R2, age 45 or under). Open **How this was decided** on one card.

## Take 2 · Who it is for (0:35–0:50)

Point at the start screen. Say: *"Lakshmi is widowed and reads only Telugu. She doesn't know which
schemes she can claim, and the middleman charges her to ask."*

## Take 3 · Messy speech, in English so the voice is heard (0:50–1:45)

Click **English**, then **More** (the ⋯ button) → **Start over**, then **Start talking**.

| Type / say | Bharosa answers |
|---|---|
| `My husband passed away last year, I have two children, I work in people's homes` | How old are you? |
| `50` | widowed, married or single? |
| `Widowed` | How many children…? |
| `1` | **I heard 1 child. Now please say how old your child is.** |
| `20` | land question (her answer overrides the "two children" heard earlier) |
| `no land` | income question |
| `200 per day` | **Please say how much you earn in a whole month, not in a day or a year.** |
| `6000` | ration-card question |
| `I don't have one` | results: Child scholarship **Does not qualify** (her child is 20, rule R1 needs under 18) |

Say: *"It never guesses. A daily wage is not turned into a monthly one; it asks."*

Then open **Demo scenarios** (collapsed, marked "not part of the product"; or load the page with `?demo=1`):
- **Correction · 2 → 3**: tap the mic until results → the children chip shows **was 2 → now 3**.
- **Self-correction · "35, actually 40"**: the value after "actually" wins.

## Take 4 · Hindi (1:45–2:10)

Click **हिन्दी**, **More** → **Start over**, choose **Hindi caller** (Demo scenarios), **Start talking**,
tap the mic for each answer. Every line is Hindi, spoken by Chrome's Hindi voice; results show
**विधवा पेंशन · पात्र**. Say: *"Telugu, Hindi, English, or mixed in one sentence."*

## Take 5 · Proof (2:10–2:40)

Open http://localhost:5173/tests → **Run all** → **10/10 passed**. Point at the **SAMPLE DATA** banner.
Say: *"Ten required cases, same code, offline. Code decides eligibility, not the AI. These are sample
rules until someone checks them against the official source."*

## Take 6 · Close (2:40–3:00)

Say: *"Next: a toll-free number on the same engine, then a 50-household pilot with self-help groups.
`docker compose up` runs it with no keys."*

## Honesty checks

- Don't claim a live phone line, real SMS or official rules.
- Telugu speech depends on the optional key's quota; text replies are the honest fallback.
- Mention Wispr Flow only if you dictated with it in the video.
