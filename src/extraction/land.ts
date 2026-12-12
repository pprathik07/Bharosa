/**
 * @name land.ts
 * @functionality Reads land in acres, adding guntas at the fixed unit 40 guntas = 1 acre ("2 acres 20 guntas" = 2.5).
 * @layer extraction (pure)
 * @see docs/decisions.md D52
 */
import type { Lexicon, Span, Token } from './lexicon';
import { findPhrases } from './lexicon';
import type { NumberSpan } from './numbers';

// A unit conversion is a fact about units, not an eligibility rule, so it is safe to apply (D52).
export const GUNTAS_PER_ACRE = 40;

function numberRightBefore(numbers: readonly NumberSpan[], spans: readonly Span[]): number | null {
  for (const span of spans) {
    const hit = numbers.find((n) => n.end === span.start);
    if (hit !== undefined) return hit.value;
  }
  return null;
}

/** Acres said with a unit word, plus guntas; null when no number sits right before a land unit. */
export function landAcresFrom(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): number | null {
  const acres = numberRightBefore(numbers, findPhrases(tokens, lexicon.groups.landUnits));
  const guntas = numberRightBefore(numbers, findPhrases(tokens, lexicon.groups.guntaUnits));
  if (acres === null && guntas === null) return null;
  return (acres ?? 0) + (guntas ?? 0) / GUNTAS_PER_ACRE;
}
