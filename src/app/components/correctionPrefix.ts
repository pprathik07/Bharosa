/**
 * @name correctionPrefix.ts
 * @functionality The words a read-back "Change" puts in the typed box: a name for the fact that the read-back parser itself knows, in her language, so she only adds the value (D33, N2).
 * @layer app (UI)
 * @see docs/decisions.md D45, D109 (6)
 */
import type { Lexicon, RevisableFact } from '../../extraction/lexicon';
import { normalizeText } from '../../extraction/lexicon';
import type { Lang } from '../../domain/types';
import { FACT_NAME_KEYS } from '../../i18n/keys';
import { label } from './text';

// A 128-code-point block stands for a script here (Latin, Devanagari, Telugu each fit in one).
function scriptOf(text: string): number {
  return (text.codePointAt(0) ?? 0) >> 7;
}

/**
 * Prefers the on-screen name when the parser knows it, else the parser's first name in the same script as it, else
 * its first name in any script (the lexicons are merged, so any of them is understood).
 * Never a value: the box holds only the name and a space, and nothing is sent until she types the value.
 */
export function correctionPrefix(fact: RevisableFact, lang: Lang, lexicon: Lexicon): string {
  const shown = normalizeText(label(FACT_NAME_KEYS[fact], lang));
  const known = lexicon.factNames[fact].map((phrase) => phrase.join(' '));
  if (known.includes(shown)) return `${shown} `;
  const inScript = known.find((name) => scriptOf(name) === scriptOf(shown));
  return `${inScript ?? known[0] ?? shown} `;
}
