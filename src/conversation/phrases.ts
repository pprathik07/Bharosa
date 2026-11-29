/**
 * @name phrases.ts
 * @functionality phrase(key, lang, params): fills a phrase-bank line, falling back to English with a flag.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §9
 */
import type { PhraseKey, PhraseParams, SpokenLine } from '../domain/outputs';
import type { Lang } from '../domain/types';
import { EN } from '../i18n/en';
import { HI } from '../i18n/hi';
import { TE } from '../i18n/te';

const BANKS: { readonly [L in Lang]: Readonly<Partial<Record<PhraseKey, string>>> } = { en: EN, te: TE, hi: HI };

export class PhraseParamError extends Error {
  constructor(key: PhraseKey, name: string) {
    super(`Phrase '${key}' needs parameter '${name}'`);
    this.name = 'PhraseParamError';
  }
}

export function placeholders(template: string): string[] {
  return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '');
}

function fill(key: PhraseKey, template: string, params: PhraseParams): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    // A missing parameter is a code bug; speaking "{helpline}" aloud would be worse than failing.
    if (value === undefined) throw new PhraseParamError(key, name);
    return String(value);
  });
}

export function phrase(key: PhraseKey, lang: Lang, params: PhraseParams = {}): SpokenLine {
  const own = BANKS[lang][key];
  const template = own ?? EN[key];
  return { key, lang, text: fill(key, template, params), params, fallbackLanguageUsed: own === undefined };
}
