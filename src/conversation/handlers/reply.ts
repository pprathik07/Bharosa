/**
 * @name reply.ts
 * @functionality Small shared replies: which re-ask line fits a refused answer, and the children's-ages follow-up.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §6, docs/decisions.md D37, D42, D52
 */
import type { PhraseKey } from '../../domain/outputs';
import type { Invalid } from '../confirmAnswer';
import type { Turn } from '../turn';

/** Says what to fix: a bare "yes", two answers at once, a daily figure, a birth year, grandchildren, another card, leased land. */
export function reaskKey(parsed: Invalid, bare: boolean): PhraseKey {
  if (bare) return 'reask_value';
  switch (parsed.reason) {
    case 'ambiguous':
      return 'reask_one';
    case 'notMonthly':
      return 'reask_monthly';
    case 'birthYear':
      return 'reask_age_years';
    case 'grandchildren':
      return 'reask_own_children';
    case 'notRationCard':
      return 'reask_not_ration';
    case 'leasedLand':
      return 'reask_own_land';
    case 'needAges':
    case undefined:
      return 'reask_rephrase';
  }
}

/** The follow-up for children's ages: all of them, the one child's, or only the ones still missing. */
export function askAges(turn: Turn, count: number, given: number): Turn {
  if (given > 0) return turn.speak('reask_child_ages_rest', { remaining: String(count - given) });
  return count === 1 ? turn.speak('reask_child_age_one') : turn.speak('reask_child_ages', { count: String(count) });
}
