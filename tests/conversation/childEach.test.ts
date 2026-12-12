/**
 * @name childEach.test.ts
 * @functionality "One is 20 and one is 25": a "one" that points at a child is never a count or an age (D77), from the 10 Dec live call.
 * @layer test
 * @see src/conversation/childrenAnswer.ts, docs/decisions.md D77
 */
import { describe, expect, it } from 'vitest';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { caseContext } from '../../src/testcases/context';

const { lexicon } = caseContext();
const children = (text: string, known: { count: number; ages: number[]; askedForAges: boolean } | null = null): unknown =>
  parseAnswer('children', text, lexicon, known);
const two = (ages: number[]): unknown => ({ kind: 'value', fact: 'children', value: { count: 2, ages } });

describe('a "one" that points at a child (D77)', () => {
  it('reads the whole answer from the live call', () => {
    expect(children('Uh, I have two children, one is 20 and one more is 25.')).toEqual(two([20, 25]));
    expect(children('two children, one is 8 and the other one is 5')).toEqual(two([8, 5]));
    expect(children('I have 2 kids, one of them is 12, one is 9')).toEqual(two([12, 9]));
  });

  it('after "two children", "one is 20" is one age given, never a change to one child', () => {
    expect(children('one is 20 and one more is 25.', { count: 2, ages: [], askedForAges: true })).toEqual(two([20, 25]));
    expect(children('one is 20', { count: 2, ages: [], askedForAges: true })).toEqual({ kind: 'invalid', reason: 'needAges', count: 2, ages: [20] });
  });

  it('still reads a real "one" as a count', () => {
    expect(children('one child, aged 4')).toEqual({ kind: 'value', fact: 'children', value: { count: 1, ages: [4] } });
    expect(children('one')).toEqual({ kind: 'invalid', reason: 'needAges', count: 1, ages: [] });
  });
});
