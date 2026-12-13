/**
 * @name answerReasons.test.ts
 * @functionality Replays a real owner test call: refused answers say what to fix, and a count of children keeps until the ages come.
 * @layer tests
 * @see docs/decisions.md D37, docs/rules-engine.md (hasChildUnder18 needs every age)
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { reduce } from '../../src/conversation/machine';
import { machineContext, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import { LEXICON } from '../fixtures/lexicon';

const ctx = machineContext();
const parse = (fact: Parameters<typeof parseAnswer>[0], text: string, known: number | null = null, askedForAges = false, ages: number[] = []): ReturnType<typeof parseAnswer> =>
  parseAnswer(fact, text, LEXICON, known === null ? null : { count: known, ages, askedForAges });

describe('why an answer was refused', () => {
  it('two values at once is "say just one", not "not understood"', () => {
    expect(parse('maritalStatus', 'Married and widowed')).toEqual({ kind: 'invalid', reason: 'ambiguous' });
    expect(parse('maritalStatus', 'Another way: Are you widowed, married, or single?')).toEqual({ kind: 'invalid', reason: 'ambiguous' });
    expect(parse('age', 'I am 35 or 40')).toEqual({ kind: 'invalid', reason: 'ambiguous' });
    expect(parse('maritalStatus', 'purple banana')).toEqual({ kind: 'invalid' });
  });

  it('a count without every age asks for the ages and keeps the count', () => {
    expect(parse('children', '4')).toEqual({ kind: 'invalid', reason: 'needAges', count: 4, ages: [] });
    expect(parse('children', 'I basically have four children and everyone is between 12 and 14 years.')).toEqual({ kind: 'invalid', reason: 'needAges', count: 4, ages: [12, 14] });
    expect(parse('children', 'four children aged 12, 13 and 14')).toEqual({ kind: 'invalid', reason: 'needAges', count: 4, ages: [12, 13, 14] });
  });

  it('once the count is known, exactly that many ages completes it; a full answer still works', () => {
    expect(parse('children', '14, 13, 12 and 12', 4)).toEqual({ kind: 'value', fact: 'children', value: { count: 4, ages: [14, 13, 12, 12] } });
    expect(parse('children', '10 and 7', 2)).toEqual({ kind: 'value', fact: 'children', value: { count: 2, ages: [10, 7] } });
    expect(parse('children', 'three children, 12, 9 and 4', 2)).toEqual({ kind: 'value', fact: 'children', value: { count: 3, ages: [12, 9, 4] } });
    expect(parse('children', '12 and 14', 4)).toEqual({ kind: 'invalid', reason: 'needAges', count: 4, ages: [12, 14] });
  });
});

describe('the owner test call, replayed', () => {
  const opening = "Hello, my husband passed away last year and I have to get work in people's homes.";

  it('"Married and widowed" hears "say just one" and the question again', () => {
    const atStatus = startedWith(opening, '25 years old').state;
    expect(atStatus.currentFact).toBe('maritalStatus');
    expect(spokenKeys(reduce(atStatus, typed('Married and widowed'), ctx).effects)).toEqual(['reask_one', 'ask_maritalStatus']);
  });

  it('"4" then the ages confirms four children; the count is not a failure', () => {
    const atChildren = startedWith(opening, '25 years old', 'widowed').state;
    expect(atChildren.currentFact).toBe('children');
    const four = reduce(atChildren, typed('4'), ctx);
    expect(spokenKeys(four.effects)).toEqual(['reask_child_ages']);
    expect(four.state.consecutiveFailures).toBe(0);
    expect(four.state.facts.children).toMatchObject({ status: 'heard', value: { count: 4, ages: [] } });
    // A 14-year-old for a mother of 25 is within MIN_MOTHER_CHILD_GAP, so it is asked once; her repeat is kept (D86).
    const doubted = reduce(four.state, typed('14, 13, 12 and 12'), ctx);
    expect(spokenKeys(doubted.effects)[0]).toBe('reask_child_age_close');
    const ages = reduce(doubted.state, typed('14, 13, 12 and 12'), ctx);
    expect(ages.state.facts.children).toMatchObject({ status: 'confirmed', value: { count: 4, ages: [14, 13, 12, 12] } });
    expect(ages.state.currentFact).not.toBe('children');
  });
});
