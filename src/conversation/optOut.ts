/**
 * @name optOut.ts
 * @functionality Stop-word detection with a negation guard ("don't stop" does not stop).
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §3
 */
import type { Lexicon, Span } from '../extraction/lexicon';
import { findPhrases, tokenize } from '../extraction/lexicon';

// How many tokens a negation may sit before the stop word ("don't stop", "please do not stop").
const NEGATION_REACH = 2;

function isNegated(span: Span, negations: readonly Span[]): boolean {
  return negations.some((n) => n.end <= span.start && span.start - n.end < NEGATION_REACH);
}

export function isOptOut(text: string, lexicon: Lexicon): boolean {
  const tokens = tokenize(text);
  const stops = findPhrases(tokens, lexicon.groups.optOut);
  if (stops.length === 0) return false;
  const negations = findPhrases(tokens, lexicon.groups.negation);
  return stops.some((stop) => !isNegated(stop, negations));
}
