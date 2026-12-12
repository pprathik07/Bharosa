/**
 * @name secondLiveCall.test.ts
 * @functionality Fixes from the owner's second live call (10 Dec): "I do have" answers the ration card question, and one child or one acre is read back in the singular.
 * @layer test
 * @see src/conversation/factValues.ts, data/lexicon/en.json, docs/decisions.md D79
 */
import { describe, expect, it } from 'vitest';
import { callContext } from '../../server/turn/context';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { displayValue } from '../../src/conversation/factValues';
import type { FactEntry } from '../../src/conversation/factValues';
import { caseContext } from '../../src/testcases/context';

const { lexicon } = caseContext();
const { phrase } = callContext();
const shown = (entry: FactEntry): string => displayValue(entry, 'en', phrase);

describe('second live call (D79)', () => {
  it('"I do have" is a ration card, like "I have it"', () => {
    expect(parseAnswer('rationCard', 'I do have', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: true });
    expect(parseAnswer('rationCard', 'yes, I do have one', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: true });
  });

  it('one child and one acre are read back in the singular', () => {
    expect(shown({ fact: 'children', value: { count: 1, ages: [12] } })).toBe('1 (age 12)');
    expect(shown({ fact: 'children', value: { count: 2, ages: [12, 9] } })).toBe('2 (ages 12, 9)');
    expect(shown({ fact: 'landAcres', value: 1 })).toBe('1 acre');
    expect(shown({ fact: 'landAcres', value: 1.5 })).toBe('1.5 acres');
  });
});
