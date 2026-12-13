/**
 * @name optOut.ts
 * @functionality Stop detection: a short stop closes the call at once; a stop word inside her story never does; "don't stop" never does.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §3, docs/decisions.md D80
 */
import type { Lexicon, Span, Token } from '../extraction/lexicon';
import { findPhrases, tokenize } from '../extraction/lexicon';

// How many tokens a negation may sit before the stop word ("don't stop", "please do not stop").
const NEGATION_REACH = 2;
/** Extras allowed next to a stop word: "please stop now" closes, "please stop it now plz" does not (D80). */
export const MAX_STOP_EXTRAS = 2;
/** From this many words on she is telling something; nothing in it closes the call (D80). */
export const LONG_UTTERANCE_WORDS = 6;

function isNegated(span: Span, negations: readonly Span[]): boolean {
  return negations.some((n) => n.end <= span.start && span.start - n.end < NEGATION_REACH);
}

/** Every word outside the stop words is an allowed extra, and there are few enough of them. */
function onlyExtras(tokens: readonly Token[], stops: readonly Span[], lexicon: Lexicon): boolean {
  // Punctuation ("Stop!") is neither a word nor an extra.
  const rest = tokens.filter((t, i) => t.kind !== 'break' && !stops.some((s) => i >= s.start && i < s.end));
  const extras = findPhrases(rest, [...lexicon.groups.stopExtras, ...lexicon.groups.fillers]);
  const covered = extras.reduce((sum, span) => sum + span.end - span.start, 0);
  return covered === rest.length && extras.length <= MAX_STOP_EXTRAS;
}

export function isOptOut(text: string, lexicon: Lexicon): boolean {
  const tokens = tokenize(text);
  const words = tokens.filter((t) => t.kind !== 'break').length;
  if (words === 0 || words >= LONG_UTTERANCE_WORDS) return false;
  const negations = findPhrases(tokens, lexicon.groups.negation);
  const stops = findPhrases(tokens, lexicon.groups.optOut).filter((stop) => !isNegated(stop, negations));
  if (stops.length === 0) return false;
  // An explicit phrase ("end the call", "phone rakh do") in a short utterance is unmistakable.
  if (stops.some((stop) => stop.end - stop.start > 1)) return true;
  return onlyExtras(tokens, stops, lexicon);
}
