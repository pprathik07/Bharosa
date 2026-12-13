/**
 * @name optOutSafety.test.ts
 * @functionality A caller can always leave with a short stop, and a stop word inside her story never hangs up (D80).
 * @layer test
 * @see src/conversation/optOut.ts, docs/decisions.md D80, docs/testing.md case 8
 */
import { describe, expect, it } from 'vitest';
import { isOptOut } from '../../src/conversation/optOut';
import { caseContext } from '../../src/testcases/context';
import enLexicon from '../../data/lexicon/en.json';
import hiLexicon from '../../data/lexicon/hi.json';
import teLexicon from '../../data/lexicon/te.json';

const { lexicon } = caseContext();
const stops = (text: string): boolean => isOptOut(text, lexicon);
const STOP_WORDS = [...enLexicon.optOut, ...teLexicon.optOut, ...hiLexicon.optOut];

describe('opt-out safety (D80)', () => {
  it('the live repro does not hang up', () => {
    expect(stops('I had to stop working after he died')).toBe(false);
  });

  it.each(STOP_WORDS)('"%s" alone closes', (word) => {
    expect(stops(word)).toBe(true);
  });

  it.each(STOP_WORDS)('"%s" with up to two extras closes', (word) => {
    expect(stops(`please ${word} now`)).toBe(true);
    expect(stops(`umm ${word}`)).toBe(true);
  });

  it.each(STOP_WORDS)('"%s" inside a sentence of six or more words does not close', (word) => {
    expect(stops(`my husband said ${word} to me yesterday`)).toBe(false);
  });

  it('a single stop word with other words does not close; three extras do not either', () => {
    expect(stops('we had to stop the farm')).toBe(false);
    expect(stops('please stop it now plz')).toBe(false);
    expect(stops('stop the call')).toBe(true);
    expect(stops('bye bye')).toBe(true);
  });

  it('an explicit stop phrase closes in a short sentence', () => {
    expect(stops('please end the call')).toBe(true);
    expect(stops('ok phone rakh do')).toBe(true);
    expect(stops('please cut the call now I am busy today')).toBe(false);
  });

  it('negation still wins', () => {
    for (const text of ["don't stop", 'do not stop please', "don't cut the call", 'मत रुको']) expect(stops(text), text).toBe(false);
  });
});
