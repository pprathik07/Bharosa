/**
 * @name phrases.test.ts
 * @functionality Phrase bank completeness, matching placeholders, fallback flag.
 * @layer tests
 * @see docs/testing.md §4
 */
import { describe, expect, it } from 'vitest';
import { PhraseParamError, phrase, placeholders } from '../../src/conversation/phrases';
import { PHRASE_KEYS } from '../../src/i18n/keys';
import { EN } from '../../src/i18n/en';
import { HI } from '../../src/i18n/hi';
import { TE } from '../../src/i18n/te';

describe('phrase bank', () => {
  it('every key exists, non-empty, in en and te', () => {
    for (const key of PHRASE_KEYS) {
      expect(EN[key].trim(), `en.${key}`).not.toBe('');
      expect(TE[key].trim(), `te.${key}`).not.toBe('');
    }
  });

  it('has no keys outside PhraseKey', () => {
    expect(Object.keys(EN).sort()).toEqual([...PHRASE_KEYS].sort());
    expect(Object.keys(TE).sort()).toEqual([...PHRASE_KEYS].sort());
    for (const key of Object.keys(HI)) expect(PHRASE_KEYS).toContain(key);
  });

  it('every translation uses exactly the English placeholders', () => {
    for (const key of PHRASE_KEYS) {
      const expected = placeholders(EN[key]).sort();
      expect(placeholders(TE[key]).sort(), `te.${key}`).toEqual(expected);
      const hi = HI[key];
      if (hi !== undefined) expect(placeholders(hi).sort(), `hi.${key}`).toEqual(expected);
    }
  });

  it('Telugu lines are in Telugu script (only rule IDs, digits, placeholders and AI may be Latin)', () => {
    for (const key of PHRASE_KEYS) {
      const latin = TE[key].replace(/\{\w+\}/g, '').replace(/\bAI\b/g, '').match(/[A-Za-z]/g);
      expect(latin, `te.${key}`).toBeNull();
    }
  });
});

describe('phrase()', () => {
  it('fills placeholders', () => {
    expect(phrase('helpline_offer', 'en', { helpline: 'HELPLINE-PLACEHOLDER' })).toEqual({
      key: 'helpline_offer',
      lang: 'en',
      text: 'You can also type your answer, or call HELPLINE-PLACEHOLDER.',
      params: { helpline: 'HELPLINE-PLACEHOLDER' },
      fallbackLanguageUsed: false,
    });
  });

  it('falls back to English and flags it', () => {
    const line = phrase('greeting', 'hi');
    expect(line.text).toBe(EN.greeting);
    expect(line.fallbackLanguageUsed).toBe(true);
    expect(line.lang).toBe('hi');
  });

  it('uses the language when it has the key', () => {
    expect(phrase('goodbye', 'te')).toMatchObject({ text: TE.goodbye, fallbackLanguageUsed: false });
  });

  it('throws on a missing parameter instead of speaking a raw placeholder', () => {
    expect(() => phrase('helpline_offer', 'en')).toThrow(PhraseParamError);
  });
});
