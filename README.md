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
docker compose run --rm test   # runs the test suite in the container (1,262 tests)
```

If port 8080 is taken, Docker stops with `ports are not available ... bind`. Use another port:
`PORT=8081 docker compose up --build` (PowerShell: `$env:PORT=8081; docker compose up --build`).

**Node 20+:**

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # full suite (1,262 tests), offline, no keys
```

No API key is needed for anything. The header's **More** menu says **"Basic mode · no API key needed"**.
Voice uses the browser's own speech engine, and understanding and eligibility use written rules in
code. `docker compose run --rm test` runs the full test suite; `up` only builds and serves (D55).

**Optional AI extraction (`npm run dev` only).** Put `GEMINI_API_KEY=…` (free tier) in
`.env` or `server/.env` (both git-ignored; see `server/.env.example`).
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

Output is structured, never a transcript dump: a row of fact chips (heard vs confirmed, said in words, not colour), one verdict card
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
- **Demo scenarios** (collapsed, clearly marked "not part of the product"; `?demo=1` opens them) play scripted callers through the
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
    model{{"Gemini"}}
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

### Module map

How the main files call each other, including the live voice call path.

```mermaid
%% Generated by https://gitdiagram.com/pprathik07/Bharosa
flowchart TD

subgraph group_browser_app["Browser App"]
  node_app_ui["App Page Composition<br/>[App.tsx]"]
  node_use_session["Session Hook<br/>[useSession.ts]"]
end

subgraph group_conversation["Conversation Core"]
  node_conversation_machine["Conversation Reducer<br/>[machine.ts]"]
  node_conversation_contracts["State Events Effects<br/>[state.ts]"]
  node_confirm_handler["Confirm Handler<br/>[confirm.ts]"]
  node_confirm_answer["Confirm By Value<br/>[confirmAnswer.ts]"]
  node_readback_handler["Readback Handler<br/>[readback.ts]"]
  node_language_phrases["Language and Phrases<br/>[phrases.ts]"]
end

subgraph group_understanding_domain["Understanding and Eligibility"]
  node_extractor_interface["Extractor Interface<br/>[extractor.ts]"]
  node_rule_extractor["Rule-Based Extractor"]
  node_lexicon["Lexicon and Numbers<br/>[lexicon.ts]"]
  node_domain_rules["Eligibility Rules<br/>[rules.ts]"]
  node_domain_outputs["Domain Output Contracts<br/>[outputs.ts]"]
  node_required_facts["Required Facts<br/>[requiredFacts.ts]"]
  node_scheme_data["Scheme Data Loader<br/>[schemes.ts]"]
  node_i18n_keys["Phrase Keys<br/>[keys.ts]"]
end

subgraph group_adapters_ports["Speech Adapters and Ports"]
  node_session_ports["Session Port Wiring<br/>[sessionPorts.ts]"]
  node_speech_input_port["Speech Input Port<br/>[speechInput.ts]"]
  node_browser_speech_adapters["Browser Speech Adapters<br/>[webSpeechInput.ts]"]
  node_sms_preview["SMS Preview Sender"]
end

subgraph group_live_call["Live Voice Call"]
  node_call_room["Call Room Hook<br/>[useCallRoom.ts]"]
  node_call_clips["Call Contract and Clips<br/>[clips.ts]"]
  node_turn_engine["Turn Engine<br/>[engine.ts]"]
  node_turn_server["Turn Server<br/>[server.ts]"]
  node_python_agent["Live Call Agent<br/>[bharosa_agent.py]"]
  node_turn_client["Agent Turn Client<br/>[turn_client.py]"]
end

subgraph group_optional_ai["Optional AI Extraction"]
  node_ai_extraction["AI Extraction Client<br/>[aiExtraction.ts]"]
  node_api_plugin["Dev Server API<br/>[apiPlugin.ts]"]
end

node_caller(("Caller"))
node_gemini_model{{"Gemini"}}

node_caller -.->|"speaks or types"| node_app_ui
node_app_ui -->|"creates session"| node_use_session
node_app_ui -->|"computes required"| node_required_facts
node_use_session -->|"dispatches events"| node_conversation_machine
node_use_session -->|"creates extractor"| node_rule_extractor
node_use_session -->|"speaks via ports"| node_session_ports
node_use_session -->|"requests extraction"| node_ai_extraction
node_use_session -->|"loads clip manifest"| node_call_clips
node_session_ports -->|"wires adapters"| node_browser_speech_adapters
node_session_ports -->|"wires SMS preview"| node_sms_preview
node_browser_speech_adapters -.->|"implements port"| node_speech_input_port
node_conversation_machine -->|"delegates confirm"| node_confirm_handler
node_conversation_machine -->|"delegates readback"| node_readback_handler
node_conversation_machine -->|"uses state events"| node_conversation_contracts
node_conversation_machine -->|"queues required facts"| node_required_facts
node_conversation_machine -->|"detects language"| node_language_phrases
node_confirm_handler -->|"parses direct answer"| node_confirm_answer
node_confirm_handler -->|"reads required facts"| node_required_facts
node_confirm_answer -->|"tokenizes with lexicon"| node_lexicon
node_confirm_answer -->|"matches marital status"| node_rule_extractor
node_rule_extractor -->|"matches phrases"| node_lexicon
node_rule_extractor -->|"implements extractor"| node_extractor_interface
node_language_phrases -.->|"selects phrases"| node_i18n_keys
node_scheme_data -.->|"loads schemes"| node_domain_rules
node_scheme_data -.->|"loads word lists"| node_lexicon
node_domain_rules -.->|"produces verdicts"| node_domain_outputs
node_readback_handler -.->|"returns result cards"| node_domain_outputs
node_call_room -.->|"joins live call"| node_turn_server
node_turn_server -->|"handles turns"| node_turn_engine
node_turn_engine -->|"reduces events"| node_conversation_machine
node_turn_engine -->|"attaches approved clips"| node_call_clips
node_turn_engine -->|"checks script mixing"| node_language_phrases
node_python_agent -->|"sends turns"| node_turn_client
node_turn_client -.->|"calls turn service"| node_turn_server
node_ai_extraction -.->|"requests heard facts"| node_api_plugin
node_api_plugin -.->|"calls model"| node_gemini_model

click node_app_ui "https://github.com/pprathik07/bharosa/blob/main/src/app/App.tsx"
click node_use_session "https://github.com/pprathik07/bharosa/blob/main/src/app/hooks/useSession.ts"
click node_call_room "https://github.com/pprathik07/bharosa/blob/main/src/app/call/useCallRoom.ts"
click node_session_ports "https://github.com/pprathik07/bharosa/blob/main/src/app/hooks/sessionPorts.ts"
click node_speech_input_port "https://github.com/pprathik07/bharosa/blob/main/src/ports/speechInput.ts"
click node_browser_speech_adapters "https://github.com/pprathik07/bharosa/blob/main/src/adapters/webSpeechInput.ts"
click node_sms_preview "https://github.com/pprathik07/bharosa/blob/main/src/adapters/smsPreviewSender.ts"
click node_conversation_machine "https://github.com/pprathik07/bharosa/blob/main/src/conversation/machine.ts"
click node_conversation_contracts "https://github.com/pprathik07/bharosa/blob/main/src/conversation/state.ts"
click node_confirm_handler "https://github.com/pprathik07/bharosa/blob/main/src/conversation/handlers/confirm.ts"
click node_confirm_answer "https://github.com/pprathik07/bharosa/blob/main/src/conversation/confirmAnswer.ts"
click node_readback_handler "https://github.com/pprathik07/bharosa/blob/main/src/conversation/handlers/readback.ts"
click node_language_phrases "https://github.com/pprathik07/bharosa/blob/main/src/conversation/phrases.ts"
click node_call_clips "https://github.com/pprathik07/bharosa/blob/main/src/conversation/clips.ts"
click node_extractor_interface "https://github.com/pprathik07/bharosa/blob/main/src/extraction/extractor.ts"
click node_rule_extractor "https://github.com/pprathik07/bharosa/blob/main/src/extraction/ruleBasedExtractor.ts"
click node_lexicon "https://github.com/pprathik07/bharosa/blob/main/src/extraction/lexicon.ts"
click node_domain_rules "https://github.com/pprathik07/bharosa/blob/main/src/domain/rules.ts"
click node_domain_outputs "https://github.com/pprathik07/bharosa/blob/main/src/domain/outputs.ts"
click node_required_facts "https://github.com/pprathik07/bharosa/blob/main/src/domain/requiredFacts.ts"
click node_scheme_data "https://github.com/pprathik07/bharosa/blob/main/src/domain/schemes.ts"
click node_i18n_keys "https://github.com/pprathik07/bharosa/blob/main/src/i18n/keys.ts"
click node_turn_engine "https://github.com/pprathik07/bharosa/blob/main/server/turn/engine.ts"
click node_turn_server "https://github.com/pprathik07/bharosa/blob/main/server/turn/server.ts"
click node_python_agent "https://github.com/pprathik07/bharosa/blob/main/agent/bharosa_agent.py"
click node_turn_client "https://github.com/pprathik07/bharosa/blob/main/agent/bharosa_call/turn_client.py"
click node_ai_extraction "https://github.com/pprathik07/bharosa/blob/main/src/app/aiExtraction.ts"
click node_api_plugin "https://github.com/pprathik07/bharosa/blob/main/server/apiPlugin.ts"

classDef toneNeutral fill:#f8fafc,stroke:#334155,stroke-width:1.5px,color:#0f172a
classDef toneBlue fill:#dbeafe,stroke:#2563eb,stroke-width:1.5px,color:#172554
classDef toneAmber fill:#fef3c7,stroke:#d97706,stroke-width:1.5px,color:#78350f
classDef toneMint fill:#dcfce7,stroke:#16a34a,stroke-width:1.5px,color:#14532d
classDef toneRose fill:#ffe4e6,stroke:#e11d48,stroke-width:1.5px,color:#881337
classDef toneIndigo fill:#e0e7ff,stroke:#4f46e5,stroke-width:1.5px,color:#312e81
classDef toneTeal fill:#ccfbf1,stroke:#0f766e,stroke-width:1.5px,color:#134e4a
class node_app_ui,node_use_session toneBlue
class node_conversation_machine,node_conversation_contracts,node_confirm_handler,node_confirm_answer,node_readback_handler,node_language_phrases toneAmber
class node_extractor_interface,node_rule_extractor,node_lexicon,node_domain_rules,node_domain_outputs,node_required_facts,node_scheme_data,node_i18n_keys toneMint
class node_session_ports,node_speech_input_port,node_browser_speech_adapters,node_sms_preview toneRose
class node_call_room,node_call_clips,node_turn_engine,node_turn_server,node_python_agent,node_turn_client,node_caller,node_gemini_model toneIndigo
class node_ai_extraction,node_api_plugin toneTeal
```

## Provenance

The design draws on the author's earlier voice-agent work. All code in this repository was written
for this event. Telugu and Hindi are both complete (every line, scheme name and answer button), but the
wording is a draft pending review by native speakers.

On commit history: the work was built in phases during the hackathon, and on the final day the
local history was reorganised into one commit per phase (P0 to P5, then the final additions) before
the first push. That is why every commit carries the same date. No code predates the event.
