/**
 * @name verdicts.ts
 * @functionality Results display helpers: the verdict counts for the strip, cards ordered Qualifies, May qualify, Does not qualify (the engine's order kept within each), and the card's tone.
 * @layer app (UI)
 * @see docs/decisions.md D109 (7)
 */
import type { ResultCard, StateName } from '../../domain/outputs';
import type { SchemeOutcome } from '../../domain/types';

export const OUTCOMES: readonly SchemeOutcome[] = ['QUALIFIES', 'MAY_QUALIFY', 'DOES_NOT_QUALIFY'];

export type Tone = 'yes' | 'maybe' | 'no';
export const TONE: Readonly<Record<SchemeOutcome, Tone>> = { QUALIFIES: 'yes', MAY_QUALIFY: 'maybe', DOES_NOT_QUALIFY: 'no' };

export function verdictCounts(cards: readonly ResultCard[]): Readonly<Record<SchemeOutcome, number>> {
  const count = (outcome: SchemeOutcome): number => cards.filter((c) => c.outcome === outcome).length;
  return { QUALIFIES: count('QUALIFIES'), MAY_QUALIFY: count('MAY_QUALIFY'), DOES_NOT_QUALIFY: count('DOES_NOT_QUALIFY') };
}

/** Display order only: it never changes an outcome, and ties keep the engine's own order. */
export function orderedCards(cards: readonly ResultCard[]): ResultCard[] {
  return OUTCOMES.flatMap((outcome) => cards.filter((c) => c.outcome === outcome));
}

/** States where the SMS question is open, so "show the text summary" can still be asked for (answerChips offers the same chips). */
export const SMS_QUESTION: readonly StateName[] = ['RESULTS', 'SMS_OFFER'];
