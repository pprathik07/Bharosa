/**
 * @name attribution.test.ts
 * @functionality Whose number is it: relatives' ages and "N years ago" are dropped; her own numbers stay, in en, te and hi.
 * @layer tests
 * @see docs/decisions.md D52
 */
import { describe, expect, it } from 'vitest';
import { numbersAboutHer } from '../../src/extraction/attribution';
import { tokenize } from '../../src/extraction/lexicon';
import { landAcresFrom } from '../../src/extraction/land';
import { findNumbers } from '../../src/extraction/numbers';
import { LEXICON } from '../fixtures/lexicon';

function hers(text: string): number[] {
  const tokens = tokenize(text);
  return numbersAboutHer(tokens, findNumbers(tokens, LEXICON.numbers), LEXICON).map((n) => n.value);
}

function acres(text: string): number | null {
  const tokens = tokenize(text);
  return landAcresFrom(tokens, findNumbers(tokens, LEXICON.numbers), LEXICON);
}

describe('numbersAboutHer', () => {
  it.each([
    ['my husband is 50, I am 45', [45]],
    ['he died 2 years ago', []],
    ['my mother-in-law is 70', []],
    ['I am 38', [38]],
    ['మా ఆయనకి 50, నాకు 45', [45]],
    ['రెండు సంవత్సరాల క్రితం చనిపోయారు', []],
    ['पति 50 के थे, मैं 45 की हूँ', [45]],
    ['दो साल पहले', []],
  ])('"%s" keeps %j', (text, expected) => {
    expect(hers(text)).toEqual(expected);
  });

  it('a relative word does not reach across a pause', () => {
    expect(hers('my son. I am 40')).toEqual([40]);
  });
});

describe('landAcresFrom', () => {
  it('reads acres, guntas and both together, 40 guntas to an acre', () => {
    expect(acres('2 acres')).toBe(2);
    expect(acres('10 guntas')).toBe(0.25);
    expect(acres('1 acre 20 guntas')).toBe(1.5);
    expect(acres('no unit here 5')).toBeNull();
  });
});
