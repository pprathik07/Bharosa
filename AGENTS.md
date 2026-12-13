# AGENTS.md — READ THIS FIRST

**Project:** Bharosa — a voice-first welfare-scheme helper (browser prototype).
**Event:** Build for Bharat, Round 2. **One submission only. Deadline: Mon 30 Nov 2026, 11:59 pm IST.**
**Scope:** ONE core flow that works end to end. Not a full product. If a task is not on this
page or in `docs/build-plan.md`, do not build it. Ask.

## The one-sentence product

A person describes their situation by voice (or typing). The app confirms each deciding fact by
having her say its value, then **ordinary code** checks written scheme rules and returns
Qualifies / May qualify / Does not qualify, each with the rule and source, plus a simulated SMS
summary. The AI never decides eligibility.

## Reading order (do not skip)

1. `AGENTS.md` (this file)
2. `docs/edge.md` — the rulebook: non-negotiables N1-N12 (a feature that breaks one is cut)
3. `docs/decisions.md` — what is already decided, and what is still OPEN
4. `docs/architecture.md` — layers, the dependency rule, the call architecture
5. `docs/data-model.md` — every type, JSON shape and output contract
6. `docs/rules-engine.md` — exact eligibility semantics
7. `docs/conversation-flow.md` — state machine, call stages, phrases, error handling
8. `docs/readback-spec.md`, `docs/voice-call.md`, `docs/clips.md` — finale features
9. `docs/system-design.md` — runtime flow, effects, config, logging
10. `docs/testing.md` and `docs/eval-set.md` — the required cases, the eval set, definition of done
11. `docs/finale-plan.md` — gates and cut order (`docs/build-plan.md` is the Round 2 history)

## Finale working rules (D44, 13 Dec 2026)

- **Never `git commit`, never `git push`.** Leave every change in the working tree; the owner
  handles git by hand. Do not create branches or tags either.
- **No secrets in tracked files.** Keys live only in git-ignored `.env` files (`server/.env`,
  `agent/.env`, `spike/.env`); examples hold empty placeholders. Run `npm run scan` before a gate.
- **No client work.** No client code, prompts, keys, voice IDs, names, call logs or recordings.
  Own accounts and own keys only (N12).
- **One engine.** The call goes through `server/turn/` into the same reducer. Never copy rules
  into `agent/` or any other language; never put an LLM in the call loop (D46, D49).
- **New scheme = data; new kind of fact = a decision entry first** (D53).
- **Every decision made while building goes into `docs/decisions.md` before it is built.**
- Report after every task in the format below.

## Hard rules (non-negotiable)

1. **Code decides eligibility.** The domain layer is pure TypeScript. No model, no network, no
   browser API inside `src/domain/`.
2. **No secret keys, ever, to run.** `npm install && npm run dev` must work on a fresh clone with
   no `.env`. `npm test` must pass with no network. Optional keys may enable optional features
   only (see `decisions.md` D2). Talking needs no key: the default speech is the browser's own,
   and keys only switch on optional upgrades.
3. **Never invent facts.** No invented phone numbers, addresses, URLs, amounts or eligibility
   rules. Use the placeholders `HELPLINE-PLACEHOLDER` and `SOURCE-URL-PLACEHOLDER`. Every scheme
   has `status: "SAMPLE"` until a human verifies it against the official source.
4. **Confirm by value, never by "yes".** A deciding fact is confirmed only when the user states
   its value in answer to the direct question. A bare yes/ok/అవును/हाँ is rejected. The direct
   answer overrides the free-speech value.
5. **All user-facing text comes from the phrase bank** (`src/i18n/`), keyed by `PhraseKey`.
   No string literals shown to the user inside logic or components.
6. **Typed input is a first-class path.** The whole flow must work with no microphone and no
   speaker, giving identical results to voice.
7. **Everything is typed and validated.** TypeScript `strict`. No `any`. JSON data is validated
   with zod at load time and fails loudly.
8. **Every output is a defined object.** User-visible output is one of the contracts in
   `docs/data-model.md` (`SpokenLine`, `ResultCard`, `SmsPreview`, `FactsTableRow`). Never
   assemble free-form strings from facts in the UI.
9. **No PII in logs.** Log state names, fact *names* and statuses, rule IDs and outcomes. Never
   log fact values, names, phone numbers or raw transcripts.
10. **Respect the layers.** See `docs/architecture.md`. A forbidden import fails the lint/test.
11. **No persistence.** Session state lives in memory only. No localStorage, cookies or backend.
12. **When unsure about an architectural choice: STOP and ask.** Do not guess. Add the question to
    `docs/decisions.md` under OPEN QUESTIONS.

## Definition of done (for every task)

A task is done only when ALL of these are true:

- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run lint` passes
- [ ] `npm test` passes (and you added tests for what you changed)
- [ ] No new `any`, no new hardcoded user-facing string, no new forbidden import
- [ ] Any new output uses an existing contract or you added one to `data-model.md`
- [ ] You report back using the format below

## Report format after every task

```
CHANGED: <files and one line each>
TESTS: <commands run and results>
DECISIONS TOUCHED: <decisions.md ids, or "none">
OPEN QUESTIONS: <anything you were unsure about, or "none">
```

## Style

- Small pure functions. One responsibility per file. Explicit input and output types on every
  exported function.
- Names describe intent, not mechanism (`confirmFact`, not `handleInput2`).
- Comments explain *why*, never *what*.
- No dead code, no commented-out code, no TODO without an owner and a `decisions.md` entry.
- Prefer a data change (JSON, phrase bank) over a code change when adding schemes or wording.

## Stack (fixed unless `decisions.md` says otherwise)

Vite + React 18 + TypeScript (strict) + Vitest + zod + ESLint. Plain CSS. Node 20.
An optional tiny Node server in `server/` exists only to hold keys for optional features
(D1, D2). The app must never require it.
