/**
 * @name text.ts
 * @functionality label() and gloss() helpers: every visible word comes from the phrase bank.
 * @layer app (UI)
 * @see AGENTS.md rule 5
 */
import { phrase } from '../../conversation/phrases';
import type { PhraseKey, PhraseParams, SpokenLine } from '../../domain/outputs';
import type { Lang } from '../../domain/types';

/** Every visible label comes from the phrase bank (AGENTS.md rule 5). */
export function label(key: PhraseKey, lang: Lang, params?: PhraseParams): string {
  return phrase(key, lang, params).text;
}

/**
 * The English version of a label or line, shown small under Telugu or Hindi so a reviewer who
 * does not read the script can follow. Null when the line is already English.
 */
export function gloss(key: PhraseKey, lang: Lang, params?: PhraseParams): string | null {
  if (lang === 'en') return null;
  const english = phrase(key, 'en', params).text;
  return english === phrase(key, lang, params).text ? null : english;
}

export function glossOf(line: SpokenLine): string | null {
  return gloss(line.key, line.lang, line.params);
}
