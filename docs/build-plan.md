# Build plan and submission checklist

> **Finale (13 Dec 2026):** the current plan is `docs/finale-plan.md` (gates, freeze on 10 Dec,
> cut order). This file is the Round 2 plan, kept as history.

**Deadline: Mon 30 Nov 2026, 11:59 pm IST. One submission only.** Target: submit by Mon ~5 pm.
Work in this order. **Do not start a phase until the previous gate is green.**

## Phases (for the AI dev)

| Phase | Work | Gate (must be true to move on) |
|---|---|---|
| P0 Scaffold | Vite + React + TS strict, Vitest, ESLint, zod, scripts from system-design.md §9, folder layout from architecture.md, `architecture.test.ts` | `npm run dev`, `typecheck`, `lint`, `test` all run on a fresh clone |
| P1 Domain | `types.ts`, `facts.ts`, `rules.ts`, `requiredFacts.ts`, `schemes.ts` (zod), `data/schemes/telangana.json` (3 SAMPLE schemes) | all domain + data tests green, incl. precedence and boundaries |
| P2 Extraction | `numbers.ts`, `lexicon.ts`, `data/lexicon/{en,te}.json`, `ruleBasedExtractor.ts`, `confirmAnswer.ts`, `tests/fixtures/model-output.json` | cases 5 and 10 green; parsing tests green |
| P3 Conversation | `machine.ts`, events/effects/state, `language.ts`, `optOut.ts`, phrase bank `en` + `te` | cases 1–4, 6–9 green; every state handles every event |
| P4 Adapters + UI | ports, adapters, `useSession`, components, sample sentences, speech fallbacks, SAMPLE badges, SMS preview | full flow works in a browser with the mic disabled; same result by typing |
| P5 Test page + docs | `/tests` route, README, `.env.example`, debug panel | `/tests` shows 10/10; README commands verified on a fresh clone |
| P5b Key-gated extras | `server/` with one route `/api/extract`, `ModelExtractor` (4 s timeout, fallback), `dev:full` script, "basic mode" / "AI extraction on" badge | with the server stopped and no key the app behaves exactly as in P5; with it running, the mocked-server tests pass |
| **FEATURE FREEZE** | no new features after this | — |

Stretch (only after the freeze, only if everything is green): Hindi, premium Sarvam voice via `server/` (D23), live link.

After each task the dev reports in the format in `AGENTS.md`.

## Owner tasks (Prathik) — the AI dev cannot do these

| When | Task |
|---|---|
| Now | D1–D3 are answered (see decisions.md). Create **your own** model key for the optional extractor; it goes only in `server/.env` (git-ignored). Never use a client's key |
| During P3 | Review the Telugu phrase bank and the Telugu lexicon entries |
| Before the demo | Check **at least the widow pension** against the official scheme page; if you do, set `VERIFIED`, `lastChecked`, `sourceUrl` for that scheme only; leave the others SAMPLE |
| Sun night | Test speech on the browser you will record with; confirm the confidence behaviour (D7) |
| Mon morning | Fresh-clone test; record the demo; Telugu speaker re-listens to the take |
| Mon midday | Upload to YouTube (public or unlisted); export the deck as PDF; submit |

## README requirements

1. One paragraph: what it is, in plain words.
2. **Three commands:** `npm install`, `npm run dev`, `npm test`. State that **no keys are needed**.
3. What the demo is and is not: "a browser simulation of a call; no live phone line; no real SMS".
4. Supported browsers and the speech caveat (Chrome for voice; typed input everywhere).
5. Data status: SAMPLE vs VERIFIED, and how to verify a scheme.
6. How to add a scheme / state / language (the extension points).
7. Honest provenance: "The design draws on the author's earlier voice-agent work. All code in
   this repository was written for this event."
8. Link to `docs/`.

## Repository hygiene (check before submitting)

- [ ] Repo is **public**
- [ ] No secrets anywhere (search the history for `key`, `token`, `secret`)
- [ ] `.env.example` has no real values; no `.env` committed
- [ ] `npm install && npm run dev` works from a **fresh clone** on a different machine/browser
- [ ] `npm test` passes offline
- [ ] No client code, names or data
- [ ] No invented phone numbers, addresses or URLs (placeholders only)

## Demo video (YouTube, ≤ 3:00, public or unlisted)

| Time | Show |
|---|---|
| 0:00–0:20 | The problem: Lakshmi, the middleman, no way to check. One sentence on who it is for. |
| 0:20–1:20 | Real flow in Telugu: she speaks, Bharosa asks each fact, she answers, results with rule and source, SMS preview. |
| 1:20–2:10 | **Break it on purpose:** a bare "yes" is rejected; a wrong number is corrected and overrides; low confidence falls back to typing; an out-of-scope question gets the helpline; "stop" ends it. |
| 2:10–2:40 | `/tests` page: 10/10. Say: "code decides eligibility, not the AI". Show the SAMPLE badge and say why. |
| 2:40–3:00 | Launch plan in one breath. |

Record at least two takes. Keep the typed fallback ready in case Telugu recognition fails on
the day.

## Pitch deck (PDF) outline

1. **Problem** — eligible people don't claim; middlemen; wrong guidance goes undetected.
2. **Users** — who, which languages, which phone.
3. **Solution** — the flow in one diagram; "code decides, AI never guesses".
4. **What it depends on** (the brief asks for this explicitly): browser speech recognition and
   synthesis (vendor service, needs network), scheme data and who verifies it, optional model
   key, and, for a phone line later, a telephony provider with its registration.
5. **Impact** — who benefits, the measures from Round 1 (rule accuracy 100%; reach; the
   real-world check that offices confirm "Qualifies"), the honest risk (stale rules).
6. **Launch plan** — an honest 50-household pilot with a partner **to be confirmed** (do not
   name a partner you have not contacted); data verification before launch; phone line and real
   SMS as the next step.
7. **What is built today vs next** — be exact.

## Do not claim

A live phone line, real SMS, official eligibility rules (unless VERIFIED), India-wide coverage,
a measured number of unclaimed-benefit households, or a named launch partner you have not
spoken to.
