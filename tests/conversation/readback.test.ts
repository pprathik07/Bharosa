/**
 * @name readback.test.ts
 * @functionality The READBACK stage in en, te and hi: every value is read back, corrections are by value, yes or silence confirms nothing new.
 * @layer tests
 * @see docs/readback-spec.md, docs/decisions.md D45
 */
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '../../src/conversation/events';
import { MAX_READBACK_CORRECTIONS } from '../../src/conversation/handlers/readback';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { initialState } from '../../src/conversation/state';
import type { Effect } from '../../src/conversation/effects';
import { DEMO_PATHS } from '../../src/i18n/samples';
import { machineContext, play, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;
const ctx = machineContext();
const readingBack = (): SessionState =>
  startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard).state;

function step(state: SessionState, event: SessionEvent): { state: SessionState; keys: string[]; effects: Effect[] } {
  const next = reduce(state, event, ctx);
  return { state: next.state, keys: spokenKeys(next.effects), effects: next.effects };
}

const confirmedLogs = (effects: readonly Effect[]): number =>
  effects.filter((e) => e.type === 'LOG' && e.event.type === 'fact_status' && e.event.status === 'confirmed').length;

describe('entering the read-back', () => {
  it('after the last question, reads every required fact and asks for corrections; no results yet', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard);
    const keys = spokenKeys(run.turns[run.turns.length - 1] ?? []);
    expect(run.state.state).toBe('READBACK');
    expect(run.state.results).toBeNull();
    expect(keys[0]).toBe('readback_intro');
    expect(keys.filter((k) => k === 'readback_line')).toHaveLength(6);
    expect(keys[keys.length - 1]).toBe('readback_prompt');
  });

  it('a skipped fact is read back as "not given"', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.dontKnow, A.rationCard);
    const lines = (run.turns[run.turns.length - 1] ?? []).flatMap((e) => (e.type === 'SPEAK' && e.line.key === 'readback_line' ? [e.line.text] : []));
    expect(lines.some((text) => text.includes('not given'))).toBe(true);
  });
});

describe('moving on confirms nothing new (N2)', () => {
  for (const reply of ['go ahead', 'yes', 'ok']) {
    it(`"${reply}" goes to the results with the same facts`, () => {
      const before = readingBack();
      const next = step(before, typed(reply));
      expect(next.state.state).toBe('SMS_OFFER');
      expect(next.state.facts).toEqual(before.facts);
      expect(confirmedLogs(next.effects)).toBe(0);
    });
  }

  it('silence (NO_REPLY) or no speech goes to the results', () => {
    expect(step(readingBack(), { type: 'NO_REPLY' }).state.state).toBe('SMS_OFFER');
    expect(step(readingBack(), { type: 'USER_ERROR', error: { kind: 'no_speech' } }).state.state).toBe('SMS_OFFER');
  });
});

describe('corrections by value', () => {
  it('"age 40" replaces the age, logs the override, and asks again', () => {
    const next = step(readingBack(), typed('age 40'));
    expect(next.state.state).toBe('READBACK');
    expect(next.state.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
    expect(next.effects).toContainEqual({ type: 'LOG', event: { type: 'fact_overridden', fact: 'age' } });
    expect(next.keys).toEqual(['revised_ack', 'readback_prompt']);
    expect(step(next.state, typed('go ahead')).state.state).toBe('SMS_OFFER');
  });

  it('a marital word alone corrects marital status, never to widowed by inference', () => {
    const next = step(readingBack(), typed('separated'));
    expect(next.state.facts.maritalStatus).toMatchObject({ status: 'confirmed', value: 'separated' });
  });

  it('a bare number, "no" or "wrong" asks which one is wrong and changes nothing', () => {
    for (const reply of ['40', 'no', 'wrong']) {
      const before = readingBack();
      const next = step(before, typed(reply));
      expect(next.state.state, reply).toBe('READBACK');
      expect(next.state.facts, reply).toEqual(before.facts);
      expect(next.keys, reply).toEqual(['readback_which']);
    }
  });

  it('"repeat" reads everything again', () => {
    const next = step(readingBack(), typed('repeat'));
    expect(next.keys[0]).toBe('readback_intro');
    expect(next.state.state).toBe('READBACK');
  });

  // D98: the prompt after an unclear reply is the short retry, not the whole prompt.
  it('anything else is a failed turn, and the short retry is said', () => {
    const before = readingBack();
    const next = step(before, typed('banana'));
    expect(next.state.consecutiveFailures).toBe(before.consecutiveFailures + 1);
    expect(next.keys).toEqual(['reask_rephrase', 'readback_retry']);
  });

  it(`stops after ${String(MAX_READBACK_CORRECTIONS)} corrections and checks the schemes`, () => {
    const run = play([typed('age 40'), typed('age 41'), typed('age 42')], readingBack());
    expect(run.state.facts.age).toMatchObject({ value: 42 });
    expect(run.state.state).toBe('SMS_OFFER');
    expect(spokenKeys(run.turns[2] ?? [])).toContain('readback_limit');
  });

  it('"children 3" collects the ages with the usual question, then reads back again', () => {
    const asked = step(readingBack(), typed('children 3'));
    expect(asked.state.state).toBe('CONFIRM_FACT');
    expect(asked.state.awaitingAgesFor).toBe(3);
    const ages = step(asked.state, typed('12, 9 and 4'));
    expect(ages.state.state).toBe('READBACK');
    expect(ages.state.facts.children).toMatchObject({ status: 'confirmed', value: { count: 3, ages: [12, 9, 4] } });
  });
});

describe('read-back in Telugu and Hindi', () => {
  it('Telugu: "వయసు నలభై" corrects the age to 40, then "ముందుకు వెళ్ళండి" gives the results', () => {
    const path = DEMO_PATHS.find((p) => p.id === 'readback');
    if (path === undefined) throw new Error('missing readback path');
    const events: SessionEvent[] = [
      { type: 'SESSION_START' },
      ...path.steps.te.map((s): SessionEvent => ({ type: 'USER_TRANSCRIPT', transcript: { text: s.text, confidence: 0.9, lang: 'te', channel: 'speech' } })),
    ];
    const run = play(events, initialState('te'));
    expect(run.state.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
    expect(run.turns.flat()).toContainEqual({ type: 'LOG', event: { type: 'fact_overridden', fact: 'age' } });
    const readback = run.turns.flat().flatMap((e) => (e.type === 'SPEAK' && e.line.key.startsWith('readback_') ? [e.line] : []));
    expect(readback.length).toBeGreaterThan(0);
    for (const line of readback) expect(line.text, line.key).toMatch(/[ఀ-౿]/);
  });

  it('Hindi: "उम्र चालीस" corrects the age, then "आगे बढ़ो" gives the results', () => {
    const run = play(
      [
        { type: 'SESSION_START' },
        typed('मेरे पति की मृत्यु हो गई, तीन बच्चे हैं, मैं घरों में काम करती हूँ'),
        typed('मेरी उम्र पैंतीस साल है'),
        typed('विधवा'),
        typed('तीन बच्चे, बारह, नौ और चार'),
        typed('कोई ज़मीन नहीं'),
        typed('आठ हजार'),
        typed('राशन कार्ड नहीं है'),
      ],
      initialState('hi'),
    );
    expect(run.state.state).toBe('READBACK');
    const corrected = step(run.state, typed('उम्र चालीस'));
    expect(corrected.state.facts.age).toMatchObject({ status: 'confirmed', value: 40 });
    const done = step(corrected.state, typed('आगे बढ़ो'));
    expect(done.state.state).toBe('SMS_OFFER');
    expect(done.state.results?.length).toBe(5);
  });
});
