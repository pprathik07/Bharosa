/**
 * @name asrJunk.ts
 * @functionality Spots speech-recogniser junk (empty, fillers only, or another Indian script) so it is an unheard turn, never an answer.
 * @layer conversation (pure)
 * @see docs/decisions.md D58
 */
import type { Lexicon } from '../extraction/lexicon';
import { contentTokens, tokenize, withoutFillers } from '../extraction/lexicon';

// Scripts Bharosa does not speak: text mostly in one of these is a mis-hearing, not her answer.
const OTHER_SCRIPTS = /[\p{Script=Kannada}\p{Script=Tamil}\p{Script=Malayalam}\p{Script=Bengali}\p{Script=Gujarati}\p{Script=Gurmukhi}\p{Script=Oriya}]/gu;
const OWN_SCRIPTS = /[\p{Script=Telugu}\p{Script=Devanagari}A-Za-z0-9]/gu;

export function isAsrJunk(text: string, lexicon: Lexicon): boolean {
  const trimmed = text.trim();
  // A single digit is a real answer ("3" children); a single letter or mark is not.
  if ((trimmed.replace(/[\p{P}\s]/gu, '').match(/./gu) ?? []).length < 2 && !/\d/.test(trimmed)) return true;
  if (contentTokens(withoutFillers(tokenize(trimmed), lexicon)).length === 0) return true;
  const other = (trimmed.match(OTHER_SCRIPTS) ?? []).length;
  return other > 0 && other >= (trimmed.match(OWN_SCRIPTS) ?? []).length;
}
