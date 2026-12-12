/**
 * @name parseAnswer.test.ts
 * @functionality Direct-answer parsing: accept and reject per fact in te/hi/en.
 * @layer tests
 * @see docs/conversation-flow.md §10
 */
import { describe, expect, it } from 'vitest';
import type { ParseResult } from '../../src/conversation/confirmAnswer';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import type { FactKey } from '../../src/domain/types';
import { LEXICON } from '../fixtures/lexicon';

const parse = (fact: FactKey, text: string): ParseResult => parseAnswer(fact, text, LEXICON);

function value(fact: FactKey, text: string): unknown {
  const result = parse(fact, text);
  return result.kind === 'value' ? result.value : result.kind;
}

describe('parseAnswer accepts a direct value (te / hi / en)', () => {
  it.each([
    ['age', '35', 35],
    ['age', 'I am thirty five years old', 35],
    ['age', 'నా వయసు ముప్పై ఐదు', 35],
    ['age', 'मेरी उम्र 35 साल है', 35],
    ['maritalStatus', 'widowed', 'widowed'],
    ['maritalStatus', 'వితంతువు', 'widowed'],
    ['maritalStatus', 'विधवा', 'widowed'],
    ['maritalStatus', 'I am not married', 'single'],
    ['maritalStatus', 'అవివాహిత', 'single'],
    ['maritalStatus', 'शादीशुदा', 'married'],
    ['children', 'two children, 10 and 7', { count: 2, ages: [10, 7] }],
    ['children', 'ముగ్గురు, 12, 9, 4', { count: 3, ages: [12, 9, 4] }],
    ['children', 'दो बच्चे, 5 और 3', { count: 2, ages: [5, 3] }],
    ['children', 'no children', { count: 0, ages: [] }],
    ['children', 'పిల్లలు లేరు', { count: 0, ages: [] }],
    ['children', 'कोई नहीं', { count: 0, ages: [] }],
    ['landAcres', '1.5 acres', 1.5],
    ['landAcres', 'no land', 0],
    ['landAcres', 'రెండు ఎకరాలు', 2],
    ['landAcres', 'दो एकड़', 2],
    ['monthlyIncome', '6000', 6000],
    ['monthlyIncome', 'eight thousand rupees', 8000],
    ['monthlyIncome', 'ఎనిమిది వేలు', 8000],
    ['monthlyIncome', 'आठ हजार', 8000],
    ['rationCard', 'I have a ration card', true],
    ['rationCard', "I don't have one", false],
    ['rationCard', 'నా దగ్గర రేషన్ కార్డు ఉంది', true],
    ['rationCard', 'నా దగ్గర లేదు', false],
    ['rationCard', 'मेरे पास राशन कार्ड है', true],
    ['rationCard', 'राशन कार्ड नहीं है', false],
  ] as const)('%s: %s', (fact, text, expected) => {
    expect(value(fact, text)).toEqual(expected);
  });
});

describe('parseAnswer rejects (te / hi / en)', () => {
  it.each([
    ['age', 'yes'],
    ['age', 'I am 35 or 40'],
    ['age', '150'],
    // 0 cannot be her age (D69); a child's age of 0 is a different fact.
    ['age', '0'],
    ['age', 'I am 0 years old'],
    ['age', 'అవును'],
    ['age', 'हाँ'],
    ['maritalStatus', 'yes'],
    ['maritalStatus', 'widowed and married'],
    ['maritalStatus', 'అవును'],
    ['maritalStatus', 'ठीक है'],
    ['children', '10 and 7'],
    ['children', 'two children'],
    ['children', 'yes'],
    ['children', 'అవును'],
    ['children', 'हाँ'],
    ['children', 'one child aged 70'],
    ['landAcres', '2 or 3 acres'],
    ['landAcres', 'సరే'],
    ['landAcres', 'जी'],
    ['monthlyIncome', 'between 5000 and 8000'],
    ['monthlyIncome', 'ok'],
    ['monthlyIncome', 'లేదు'],
    ['monthlyIncome', 'नहीं'],
    ['rationCard', 'yes'],
    ['rationCard', 'no'],
    ['rationCard', 'ok'],
    ['rationCard', 'అవును'],
    ['rationCard', 'లేదు'],
    ['rationCard', 'हाँ'],
    ['rationCard', 'नहीं'],
    ['rationCard', 'I have a ration card, no I do not have one'],
    ['rationCard', 'maybe'],
    ['occupation', 'farmer'],
  ] as const)('%s: %s', (fact, text) => {
    expect(parse(fact, text)).toMatchObject({ kind: 'invalid' });
  });
});

describe('skip', () => {
  it.each(['I don\'t know', 'తెలియదు', 'पता नहीं', 'skip'])('%s is a skip for any fact', (text) => {
    expect(parse('monthlyIncome', text)).toEqual({ kind: 'skip' });
    expect(parse('rationCard', text)).toEqual({ kind: 'skip' });
  });
});
