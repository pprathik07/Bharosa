/**
 * @name attribution.ts
 * @functionality Whose number is it: drops numbers said about another person or as "N years ago", so they never become her age.
 * @layer extraction (pure)
 * @see docs/decisions.md D52
 */
import type { Lexicon, Span, Token } from './lexicon';
import { findPhrases } from './lexicon';
import type { NumberSpan } from './numbers';

// A relative's word reaches only the next few words, and never across a pause or another number.
const RELATIVE_REACH = 4;
const AGO_REACH = 3;

function clearBetween(tokens: readonly Token[], from: number, to: number, numbers: readonly NumberSpan[]): boolean {
  for (let i = from; i < to; i += 1) if (tokens[i]?.kind === 'break') return false;
  return !numbers.some((n) => n.start >= from && n.end <= to);
}

function aboutARelative(tokens: readonly Token[], number: NumberSpan, relatives: readonly Span[], numbers: readonly NumberSpan[]): boolean {
  return relatives.some((r) => r.end <= number.start && number.start - r.end < RELATIVE_REACH && clearBetween(tokens, r.end, number.start, numbers));
}

function aTimeAgo(tokens: readonly Token[], number: NumberSpan, agos: readonly Span[]): boolean {
  return agos.some((a) => a.start >= number.end && a.start - number.end < AGO_REACH && clearBetween(tokens, number.end, a.start, []));
}

/**
 * The numbers that can be about her: "my husband is 50, I am 45" keeps only 45, and "he died 2 years
 * ago" keeps nothing. Used for her age only; income keeps every figure until the owner decides
 * whose income counts (decisions.md OPEN Q1).
 */
export function numbersAboutHer(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): NumberSpan[] {
  const relatives = findPhrases(tokens, lexicon.groups.relatives);
  const agos = findPhrases(tokens, lexicon.groups.timeAgo);
  return numbers.filter((n) => !aboutARelative(tokens, n, relatives, numbers) && !aTimeAgo(tokens, n, agos));
}
