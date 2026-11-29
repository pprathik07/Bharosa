# Demo video script (≤ 2:00)

Built against the four judging criteria. Every beat shows something a judge scores; nothing is filler.
Record in Chrome at a normal laptop size. Keep **Prototype controls** ready as the fallback if live
Telugu recognition misbehaves on the day (they play the same answers through the same speech port).

| Time | Show | Say (one line) | Criterion |
|---|---|---|---|
| 0:00–0:12 | Start screen: the one-line promise and **Start the call**. | "Lakshmi is widowed with two children. She doesn't know which schemes she can claim, and the middleman charges her to ask." | Problem fit (30%) |
| 0:12–0:40 | Tap **Start the call** and speak Telugu: *మా ఆయన చనిపోయి ఏడాది అయింది, ఇద్దరు పిల్లలు, ఇళ్లలో పని చేస్తాను*. The live words appear under the mic, then **Your facts** fills with heard values. | "She just talks, in Telugu. It hears widowed, two children, housework." | Voice depth (30%) |
| 0:40–1:05 | Age: say *ముప్పై ఐదు, కాదు కాదు, నలభై* → echo shows **40**. Children: say *ముగ్గురు, 12, 9, 4* → **was 2 → now 3**. Then say only *అవును* → "say the value, not just yes". | "Self-corrections work. A heard value is never trusted: she must say it, and a bare yes is refused." | Messy speech (25%) |
| 1:05–1:20 | Say a Hinglish line: *aath hazaar rupaye*. Then *actually, change my age to 35* → "Changed your age to 35". | "Code-switching works, including Hinglish written in English letters, and she can change any answer by voice." | Voice depth, messy speech |
| 1:20–1:42 | Results: three verdict cards. Open **How this was decided**: R1 ✓ *you said: widowed*, R3 ✓ *you said: ₹6,000 a month*. Ration card ✕ R1. Say yes → SMS preview. | "Written rules in code decide, rule by rule, with what she said. No AI decides her result. The SMS summary is a preview." | Structured output, UX (15%) |
| 1:42–1:55 | Open `/tests` → **Run all** → 10/10 passed. Point at the SAMPLE DATA banner. | "Ten required cases, run offline, same code. Rules are sample data until verified." | Reliability (25%) |
| 1:55–2:00 | Back to the app. | "Bharosa: speak, confirm, know. A phone line is the next step." | — |

## Before recording

- Chrome, microphone allowed, a quiet room. Check that Telugu recognition works on this machine.
- If the voice for Telugu is missing, the replies still appear on screen; say so rather than hide it.
- Do one dry run with **Prototype controls → Self-correction** to check the timing.

## Honesty checks (judges will notice)

- Say "simulated call" and "sample rules". Never say "official", "live phone line" or "real SMS".
- Hindi replies fall back to English (shown by a badge); don't claim a full Hindi conversation.
- Wispr Flow: Flow types into any text field, so dictating into the answer box goes through the same
  path as typing. Only say this if you have tried it on camera.
