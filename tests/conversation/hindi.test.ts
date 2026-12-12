/**
 * @name hindi.test.ts
 * @functionality A Hindi call works end to end: number words 11-99, answers, and Hindi result lines with no English fallback.
 * @layer tests
 * @see docs/decisions.md D40
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { initialState } from '../../src/conversation/state';
import type { Effect } from '../../src/conversation/effects';
import { play, typed } from '../../src/testcases/session';
import { LEXICON } from '../fixtures/lexicon';

describe('Hindi answers', () => {
  it('reads Hindi number words, which are single words from 11 to 99', () => {
    expect(parseAnswer('age', 'मेरी उम्र पैंतीस साल है', LEXICON)).toEqual({ kind: 'value', fact: 'age', value: 35 });
    expect(parseAnswer('age', 'बयालीस', LEXICON)).toEqual({ kind: 'value', fact: 'age', value: 42 });
    expect(parseAnswer('age', 'paintis saal', LEXICON)).toEqual({ kind: 'value', fact: 'age', value: 35 });
    expect(parseAnswer('children', 'तीन बच्चे, बारह, नौ और चार', LEXICON)).toEqual({
      kind: 'value',
      fact: 'children',
      value: { count: 3, ages: [12, 9, 4] },
    });
    expect(parseAnswer('monthlyIncome', 'आठ हजार', LEXICON)).toEqual({ kind: 'value', fact: 'monthlyIncome', value: 8000 });
    expect(parseAnswer('monthlyIncome', 'पच्चीस सौ रुपये', LEXICON)).toEqual({ kind: 'value', fact: 'monthlyIncome', value: 2500 });
    expect(parseAnswer('landAcres', 'कोई ज़मीन नहीं', LEXICON)).toEqual({ kind: 'value', fact: 'landAcres', value: 0 });
  });

  it('"with" in Hinglish is never read as a number', () => {
    expect(parseAnswer('age', 'main bachchon ke saath rehti hoon, 35', LEXICON)).toEqual({ kind: 'value', fact: 'age', value: 35 });
  });
});

describe('a full Hindi call', () => {
  const spoken = (turns: readonly Effect[][]): { key: string; text: string; fallback: boolean }[] =>
    turns.flat().flatMap((e) => (e.type === 'SPEAK' ? [{ key: e.line.key, text: e.line.text, fallback: e.line.fallbackLanguageUsed }] : []));

  it('reaches results, every line in Hindi', () => {
    const run = play(
      [
        { type: 'SESSION_START' },
        typed('मेरे पति की मृत्यु हो गई, तीन बच्चे हैं, मैं घरों में काम करती हूँ'),
        typed('मेरी उम्र पैंतीस साल है'),
        typed('विधवा'),
        typed('तीन बच्चे, बारह, नौ और चार'),
        typed('कोई ज़मीन नहीं'),
        typed('आठ हजार'),
        typed('राशन कार्ड नहीं है'),
        typed('आगे बढ़ो'),
      ],
      initialState('hi'),
    );
    expect(run.state.lang).toBe('hi');
    expect(run.state.results?.length).toBe(5);
    const lines = spoken(run.turns);
    expect(lines.length).toBeGreaterThan(6);
    for (const line of lines) {
      expect(line.fallback, line.key).toBe(false);
      expect(line.text, line.key).toMatch(/[ऀ-ॿ]/);
    }
    expect(lines.some((l) => l.key === 'results_summary')).toBe(true);
    const cards = run.turns.flat().flatMap((e) => (e.type === 'SHOW_RESULTS' ? e.cards : []));
    expect(cards.some((c) => c.headline.text.startsWith('विधवा पेंशन: ') && c.headline.key === 'result_qualifies')).toBe(true);
  });
});
