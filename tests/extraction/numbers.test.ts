/**
 * @name numbers.test.ts
 * @functionality Number words and digits in te/hi/en, multipliers, separate numbers.
 * @layer tests
 * @see docs/testing.md §4
 */
import { describe, expect, it } from 'vitest';
import { parseNumbers } from '../../src/extraction/numbers';
import { LEXICON } from '../fixtures/lexicon';

const parse = (text: string): number[] => parseNumbers(text, LEXICON.numbers);

describe('parseNumbers', () => {
  it.each([
    ['8000', [8000]],
    ['eight thousand', [8000]],
    ['ఎనిమిది వేలు', [8000]],
    ['आठ हजार', [8000]],
    ['आठ हज़ार', [8000]],
    ['35', [35]],
    ['thirty five', [35]],
    ['6,000', [6000]],
    ['1,50,000', [150000]],
    ['two lakh', [200000]],
    ['1.5 lakh', [150000]],
    ['one lakh fifty thousand', [150000]],
    ['eight thousand five hundred', [8500]],
    ['8 thousand 500', [8500]],
    ['six hundred', [600]],
    ['two', [2]],
    ['ఇద్దరు', [2]],
    ['ముగ్గురు', [3]],
    ['వంద', [100]],
    ['ఒక లక్ష', [100000]],
    ['ఆరు వేలు', [6000]],
    ['पाँच सौ', [500]],
    ['दो लाख', [200000]],
    ['एक', [1]],
    ['दस', [10]],
    ['పది', [10]],
    ['ఒకటి', [1]],
    ['8k', [8000]],
  ])('%s', (text, expected) => {
    expect(parse(text)).toEqual(expected);
  });

  it('keeps separate numbers apart', () => {
    expect(parse('two children, 10 and 7')).toEqual([2, 10, 7]);
    expect(parse('three children, 12, 9 and 4')).toEqual([3, 12, 9, 4]);
    expect(parse('10 7')).toEqual([10, 7]);
    expect(parse('20 5')).toEqual([20, 5]);
    expect(parse('ten seven')).toEqual([10, 7]);
    expect(parse('ముగ్గురు పిల్లలు, 12, 9, 4')).toEqual([3, 12, 9, 4]);
  });

  it('ignores words that only look like numbers', () => {
    expect(parse('మా ఆయన చనిపోయి ఏడాది అయింది')).toEqual([]);
    expect(parse('I have a ration card')).toEqual([]);
  });
});
