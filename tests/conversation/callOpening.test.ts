/**
 * @name callOpening.test.ts
 * @functionality On a call, an opening with nothing heard goes straight to the first question instead of looping on "tell me about your family"; the web keeps its out-of-scope reply.
 * @layer tests
 * @see docs/decisions.md D113, docs/conversation-flow.md (DESCRIBE)
 */
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '../../src/conversation/events';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { initialState } from '../../src/conversation/state';
import type { Lang } from '../../src/domain/types';
import { machineContext, spoken, spokenKeys } from '../../src/testcases/session';

interface Step {
  state: SessionState;
  keys: string[];
  failures: number;
}

function play(channel: 'web' | 'call', lang: Lang, texts: readonly string[]): Step[] {
  const ctx = machineContext(channel);
  let state = reduce(initialState(lang), { type: 'SESSION_START' }, ctx).state;
  return texts.map((text) => {
    const event: SessionEvent = spoken(text);
    const next = reduce(state, event, ctx);
    state = next.state;
    const failures = next.effects.filter((e) => e.type === 'LOG' && e.event.type === 'failure').length;
    return { state, keys: spokenKeys(next.effects), failures };
  });
}

describe('call opening with nothing heard (D113)', () => {
  it('the 13 Dec Telugu call: "Okay." moves to the age question at once', () => {
    const [first] = play('call', 'te', ['Okay.']);
    expect(first?.keys).toEqual(['ask_age']);
    expect([first?.state.state, first?.state.currentFact]).toEqual(['CONFIRM_FACT', 'age']);
    expect(first?.failures).toBe(0);
    expect(first?.state.helplineOffered).toBe(false);
  });

  it('never repeats the scheme pitch: the second "Okay." is a re-ask of the age, not a new description', () => {
    const steps = play('call', 'te', ['Okay.', 'Okay.', 'చెప్పండి first.']);
    for (const step of steps) expect(step.state.state).toBe('CONFIRM_FACT');
    expect(steps.flatMap((s) => s.keys)).not.toContain('out_of_scope');
    expect(steps.at(-1)?.state.currentFact).toBe('age');
  });

  it('after the empty opening a direct answer is confirmed as usual', () => {
    const steps = play('call', 'en', ['Okay', '62']);
    expect(steps[1]?.state.facts.age).toMatchObject({ status: 'confirmed', value: 62 });
    expect(steps[1]?.state.currentFact).toBe('maritalStatus');
  });

  it('nothing is stored from the empty opening', () => {
    const [first] = play('call', 'hi', ['ठीक है']);
    expect(first?.state.heard).toEqual({});
    expect(Object.values(first?.state.facts ?? {}).every((f) => f.status !== 'confirmed')).toBe(true);
  });

  it('an opening with facts on a call is unchanged: heard facts are kept', () => {
    const [first] = play('call', 'en', ['I am a widow and I am 40']);
    expect(first?.state.state).toBe('CONFIRM_FACT');
    expect(first?.state.heard).not.toEqual({});
  });

  it('the web keeps the out-of-scope reply and stays describing', () => {
    const [first] = play('web', 'en', ['Okay.']);
    expect(first?.keys).toEqual(['out_of_scope']);
    expect(first?.state.state).toBe('DESCRIBE');
    expect(first?.failures).toBe(1);
  });
});
