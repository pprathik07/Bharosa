/**
 * @name incomeGuards.test.ts
 * @functionality Income spellings from speech recognition, the ₹1-99 floor and the heard-amount check (D81).
 * @layer test
 * @see src/conversation/confirmAnswer.ts, docs/decisions.md D81
 */
import { describe, expect, it } from 'vitest';
import { MIN_PLAUSIBLE_MONTHLY_INCOME, parseAnswer } from '../../src/conversation/confirmAnswer';
import { caseContext } from '../../src/testcases/context';

const { lexicon } = caseContext();
const income = (text: string, heard: number | null = null): unknown => parseAnswer('monthlyIncome', text, lexicon, null, heard);
const value = (amount: number): unknown => ({ kind: 'value', fact: 'monthlyIncome', value: amount });

describe('income guards (D81)', () => {
  it.each(['hajar', 'hazar', 'hajaar', 'hazaar', 'haajar'])('"aath %s" is 8000', (word) => {
    expect(income(`aath ${word}`)).toEqual(value(8000));
  });

  it.each(['tousand', 'thousend', 'thausand'])('"six %s" is 6000', (word) => {
    expect(income(`six ${word}`)).toEqual(value(6000));
  });

  it('1 to 99 rupees is asked again; 100 and up, 0 and no income are kept', () => {
    expect(MIN_PLAUSIBLE_MONTHLY_INCOME).toBe(100);
    for (const text of ['1', '8', '99', 'aath', 'ఎనిమిది', 'आठ']) expect(income(text), text).toEqual({ kind: 'invalid' });
    expect(income('100')).toEqual(value(100));
    expect(income('6000')).toEqual(value(6000));
    expect(income('0')).toEqual(value(0));
    expect(income('no income')).toEqual(value(0));
  });

  it('an answer a thousand times smaller than the heard income is asked again', () => {
    expect(income('150', 150000)).toEqual({ kind: 'invalid' });
    expect(income('150000', 150000)).toEqual(value(150000));
    expect(income('9000', 8000)).toEqual(value(9000));
    expect(income('150')).toEqual(value(150));
  });
});
