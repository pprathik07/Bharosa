# Demo video script (≤ 3:00, hook in the first 30 seconds)

Record in Chrome at a normal laptop size. Keep **Prototype controls** ready as the fallback if live
Telugu recognition misbehaves on the day (they play the same answers through the same speech port).
Say "simulated call" and "sample rules". Never say "official", "live phone line" or "real SMS".

| Time | Show | Say (one line) | Criterion |
|---|---|---|---|
| **0:00–0:30 Hook** | Start the call. Speak *మా ఆయన చనిపోయారు, నా వయసు అరవై రెండు, monthly income మూడు వేలు*. At the age question say only *అవును* → **"say the value, not just yes"**. Say *అరవై రెండు* → **I heard 62**. Jump to the result: **Widow pension: Qualifies**, R1 ✓ R2 ✓ *(you said 62)* R3 ✓ *(you said ₹3,000)*. | "A polite yes never counts. She says the value, and written rules decide, naming each rule." | Voice depth, messy speech |
| 0:30–0:50 | Start screen and the problem: one line on who it is for. | "Lakshmi is widowed. She doesn't know which schemes she can claim, and the middleman charges her to ask." | Problem fit (30%) |
| 0:50–1:30 | A fuller call in Telugu: live words under the mic, **Your facts** filling in, then a correction: children *ఇద్దరు కాదు, ముగ్గురు, 12, 9, 4* → **was 2 → now 3**. | "It corrects itself the way people do, and shows what changed." | Messy speech (25%) |
| 1:30–2:00 | Code-switching: *aath hazaar rupaye* (Hinglish) is understood; then *actually, change my age to 35* → "Changed your age to 35" and the results re-check. | "Telugu, Hindi, English, mixed or in English letters. She can change any answer by voice." | Voice depth (30%) |
| 2:00–2:25 | Results: open **How this was decided** on two cards (one Qualifies, one Does not qualify). Say yes to the SMS → preview marked **Not sent**. | "No AI decides her result. The SMS is a preview; real SMS needs DLT registration." | Structured output, UX |
| 2:25–2:45 | `/tests` → **Run all** → 10/10. Point at the SAMPLE DATA banner and a rule's provenance in the JSON. | "Ten required cases, run offline, same code. Every rule carries its own source and date." | Reliability |
| 2:45–3:00 | Roadmap slide: phone line through the same ports. | "Next: a real phone line plugged into the same ports. The engine doesn't change." | Close |

## Before recording

- Chrome, microphone allowed, a quiet room. Check that Telugu recognition works on this machine.
- If no Telugu voice is installed, replies still appear on screen; say so rather than hide it.
- Dry-run the hook twice. It must land inside 30 seconds.

## Honesty checks

- Hindi replies fall back to English (shown by a badge); don't claim a full Hindi conversation.
- Mention Wispr Flow only for what you actually did with it.
