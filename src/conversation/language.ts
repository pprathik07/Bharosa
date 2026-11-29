/**
 * @name language.ts
 * @functionality Detects te/hi/en by script majority; digits-only or a tie keeps the previous language.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §4
 */
import type { Lang } from '../domain/types';

const SCRIPTS: readonly { lang: Lang; pattern: RegExp }[] = [
  { lang: 'te', pattern: /\p{Script=Telugu}/gu },
  { lang: 'hi', pattern: /\p{Script=Devanagari}/gu },
  { lang: 'en', pattern: /[A-Za-z]/g },
];

/** Majority script wins; digits-only text or a tie keeps the previous language (conversation-flow.md §4). */
export function detectLanguage(text: string, previous: Lang): Lang {
  const counts = SCRIPTS.map(({ lang, pattern }) => ({ lang, count: (text.match(pattern) ?? []).length }));
  const best = Math.max(...counts.map((c) => c.count));
  if (best === 0) return previous;
  const leaders = counts.filter((c) => c.count === best);
  const [leader] = leaders;
  return leaders.length === 1 && leader !== undefined ? leader.lang : previous;
}
