/**
 * @name correctionGuard.test.ts
 * @functionality D120: an answer to the open children question that names "age" stays the children answer and never changes her own confirmed age; a real D108 correction still works.
 * @layer test
 * @see docs/decisions.md D108, D120
 */
import { describe, expect, it } from 'vitest';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import type { Lang } from '../../src/domain/types';
import { callContext } from '../../server/turn/context';
import { handleTurn } from '../../server/turn/engine';
import type { TurnDeps } from '../../server/turn/engine';
import { DailyCallCount, SessionStore } from '../../server/turn/sessions';

interface After {
  state: string;
  currentFact: string | null;
  keys: string[];
  confirmed: Record<string, string | null>;
}

function call(lang: Lang, answers: readonly string[]): After {
  const now = (): number => 0;
  const deps: TurnDeps = { store: new SessionStore(now), daily: new DailyCallCount(now, 9), ctx: callContext(), clips: EMPTY_MANIFEST, defaultLang: lang, log: () => undefined };
  handleTurn({ sessionId: 'g', event: { type: 'START' } }, deps);
  let last: After = { state: '', currentFact: null, keys: [], confirmed: {} };
  for (const text of answers) {
    const out = handleTurn({ sessionId: 'g', event: { type: 'TRANSCRIPT', text, confidence: null, channel: 'typed' } }, deps);
    if (out.status !== 200) throw new Error('turn failed');
    const confirmed = Object.fromEntries(out.body.view.facts.filter((row) => row.status === 'confirmed').map((row) => [row.fact, row.confirmed]));
    last = { state: out.body.state, currentFact: out.body.view.currentFact, keys: out.body.lines.map((l) => l.key), confirmed };
  }
  return last;
}

const EN_TO_AGES = ['I am 35, a widow with 1 child', '35', 'widow', '1'];
const TE_TO_AGES = ['నా వయసు 35, నేను విధవను, ఒక బిడ్డ ఉంది', '35', 'విధవ', '1'];

describe('a child\'s age that names "age" (D120)', () => {
  it.each([
    ['en', EN_TO_AGES, 'age 5'],
    ['te', TE_TO_AGES, 'బిడ్డ వయసు 5'],
    ['te', TE_TO_AGES, 'వయసు 5 సంవత్సరాలు'],
  ] as const)('%s: "%s" is the child\'s age, her own age stays 35', (lang, before, answer) => {
    const out = call(lang, [...before, answer]);
    expect(out.keys).not.toContain('revised_ack');
    expect(out.confirmed.age).toBe('35');
    expect(out.confirmed.children).toMatch(/5/);
    expect(out.currentFact).toBe('landAcres');
  });

  it('two ages with "age" fill both children', () => {
    const out = call('en', ['I am 35, a widow with 2 children', '35', 'widow', '2', 'age 5 and 8']);
    expect(out.confirmed.age).toBe('35');
    expect(out.currentFact).toBe('landAcres');
  });
});

describe('a real correction of a confirmed answer still works (D108)', () => {
  it('"age 40" at the ration card question changes her age and asks that question again', () => {
    const out = call('en', [...EN_TO_AGES, '5', '0', '8000', 'age 40']);
    expect(out.keys).toEqual(['revised_ack', 'ask_rationCard']);
    expect(out.confirmed.age).toBe('40');
    expect(out.currentFact).toBe('rationCard');
  });
});
