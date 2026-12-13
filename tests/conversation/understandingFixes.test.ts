/**
 * @name understandingFixes.test.ts
 * @functionality Stage 2 understanding fixes: Telugu with English "ration card" (D84), "saath" as sixty only as the whole age answer (D85), a child nearly as old as her mother is asked again (D86).
 * @layer test
 * @see docs/decisions.md D84, D85, D86
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import { MIN_MOTHER_CHILD_GAP, parseAnswer } from '../../src/conversation/confirmAnswer';
import { caseContext } from '../../src/testcases/context';
import { callContext } from '../../server/turn/context';
import { handleTurn } from '../../server/turn/engine';
import type { TurnDeps } from '../../server/turn/engine';
import { DailyCallCount, SessionStore } from '../../server/turn/sessions';

const { lexicon } = caseContext();

function call(answers: readonly string[]): { state: string; currentFact: string | null; keys: string[] } {
  const now = (): number => 0;
  const deps: TurnDeps = { store: new SessionStore(now), daily: new DailyCallCount(now, 9), ctx: callContext(), clips: EMPTY_MANIFEST, defaultLang: 'en', log: () => undefined };
  handleTurn({ sessionId: 'r', event: { type: 'START' } }, deps);
  let last = { state: '', currentFact: null as string | null, keys: [] as string[] };
  for (const text of answers) {
    const out = handleTurn({ sessionId: 'r', event: { type: 'TRANSCRIPT', text, confidence: null, channel: 'typed' } }, deps);
    if (out.status !== 200) throw new Error('turn failed');
    last = { state: out.body.state, currentFact: out.body.view.currentFact, keys: out.body.lines.map((l) => l.key) };
  }
  return last;
}

describe('Telugu with English "ration card" (D84)', () => {
  it('"ration card ఉంది" has one, "ration card లేదు" has none', () => {
    expect(parseAnswer('rationCard', 'ration card ఉంది', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: true });
    expect(parseAnswer('rationCard', 'ration card లేదు', lexicon)).toEqual({ kind: 'value', fact: 'rationCard', value: false });
  });
});

describe('"saath" at the age question (D85)', () => {
  it.each(['saath', 'sath', 'saath saal', 'Sath saal', 'umm saath'])('"%s" is sixty', (text) => {
    expect(parseAnswer('age', text, lexicon)).toEqual({ kind: 'value', fact: 'age', value: 60 });
  });

  it.each(['mere saath', 'saath mein rehti hoon', 'bachchon ke saath'])('"%s" still means with', (text) => {
    expect(parseAnswer('age', text, lexicon)).toEqual({ kind: 'invalid' });
  });

  it('is never a number for another question', () => {
    expect(parseAnswer('landAcres', 'saath', lexicon)).toEqual({ kind: 'invalid' });
    expect(parseAnswer('monthlyIncome', 'saath', lexicon)).toEqual({ kind: 'invalid' });
  });
});

describe('a child nearly as old as her mother (D86)', () => {
  it('uses a named 12-year gap', () => {
    expect(MIN_MOTHER_CHILD_GAP).toBe(12);
  });

  it('the 10 Dec call: mother 60, child 50 is asked again', () => {
    const out = call(['I am 60 and married', '60', 'married', '1', '50']);
    expect([out.state, out.currentFact]).toEqual(['CONFIRM_FACT', 'children']);
    expect(out.keys).toContain('reask_child_age_close');
  });

  it('the same ages said again are kept: her own age may be the misheard one', () => {
    expect(call(['I am 60 and married', '60', 'married', '1', '50', 'one child aged 50']).currentFact).toBe('landAcres');
    expect(call(['I am 60 and married', '60', 'married', 'two children aged 50 and 10', 'two children aged 10 and 50']).currentFact).toBe('landAcres');
    expect(call(['I am 60 and married', '60', 'married', 'one child aged 50', 'one child aged 49']).currentFact).toBe('children');
  });

  it('48 for a mother of 60 is asked again; 47 is kept', () => {
    expect(call(['I am 60 and married', '60', 'married', 'one child aged 48']).currentFact).toBe('children');
    expect(call(['I am 60 and married', '60', 'married', 'one child aged 47']).currentFact).toBe('landAcres');
  });
});
