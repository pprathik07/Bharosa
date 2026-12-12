/**
 * @name trySaying.ts
 * @functionality Picks the two "Try saying" cards shown first (her language, then the mixed one); the rest wait behind "More examples".
 * @layer app (UI)
 * @see docs/decisions.md D66 (7)
 */
import type { Lang } from '../../domain/types';
import type { SampleSentence } from '../../i18n/samples';
import { TRY_SAYING } from '../../i18n/samples';

export function trySayingCards(lang: Lang): { first: SampleSentence[]; more: SampleSentence[] } {
  const first = [TRY_SAYING.find((s) => s.tag === lang), TRY_SAYING.find((s) => s.tag === 'mixed')].filter((s): s is SampleSentence => s !== undefined);
  return { first, more: TRY_SAYING.filter((s) => !first.includes(s)) };
}
