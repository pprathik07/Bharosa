/**
 * @name machine.test.ts
 * @functionality Reducer tests: every state x event, guards, failure counter, confirmation, SMS offer.
 * @layer tests
 * @see docs/conversation-flow.md
 */
import { describe, expect, it } from 'vitest';
import type { SessionEvent } from '../../src/conversation/events';
import { reduce } from '../../src/conversation/machine';
import type { SessionState } from '../../src/conversation/state';
import { initialState } from '../../src/conversation/state';
import type { StateName } from '../../src/domain/outputs';
import { STATE_NAMES } from '../../src/domain/outputs';
import { FACT_KEYS } from '../../src/domain/types';
import { allEffects, machineContext, play, spoken, spokenKeys, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';
import { deepFreeze } from '../fixtures/facts';

const A = caseInputs.answers;
const SAMPLE = caseInputs.sampleSentence;
const ctx = machineContext();

function reachedStates(): Record<StateName, SessionState> {
  const readingBack = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard).state;
  const offering = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;
  return {
    GREETING: initialState('en'),
    DESCRIBE: startedWith().state,
    CONFIRM_FACT: startedWith(SAMPLE).state,
    READBACK: readingBack,
    RESULTS: { ...offering, state: 'RESULTS' },
    SMS_OFFER: offering,
    SMS_PREVIEW: { ...offering, state: 'SMS_PREVIEW' },
    CLOSED: startedWith('stop').state,
  };
}

const EVENTS: Record<string, SessionEvent> = {
  start: { type: 'SESSION_START' },
  typed: typed('hello'),
  spokenClear: spoken('hello', 0.9),
  spokenUnclear: spoken('hello', 0.3),
  spokenNoScore: spoken('hello', null),
  spokenEmpty: spoken('   ', 0.9),
  noSpeech: { type: 'USER_ERROR', error: { kind: 'no_speech' } },
  network: { type: 'USER_ERROR', error: { kind: 'network' } },
  notAllowed: { type: 'USER_ERROR', error: { kind: 'not_allowed' } },
  unsupported: { type: 'USER_ERROR', error: { kind: 'unsupported' } },
  reopenAge: { type: 'REOPEN_FACT', fact: 'age' },
  noReply: { type: 'NO_REPLY' },
};

describe('every state reacts to every event', () => {
  const states = reachedStates();
  for (const name of STATE_NAMES) {
    for (const [label, event] of Object.entries(EVENTS)) {
      it(`${name} + ${label}`, () => {
        const state = deepFreeze(structuredClone(states[name]));
        const next = reduce(state, event, ctx);
        expect(STATE_NAMES).toContain(next.state.state);
        if (name === 'CLOSED') {
          expect(next.effects).toEqual([]);
          expect(next.state).toBe(state);
        }
      });
    }
  }
});

describe('global guards', () => {
  it('a speech score of null or 0 is "not provided", not low confidence (D7)', () => {
    for (const confidence of [null, 0]) {
      const run = play([spoken(A.age, confidence)], startedWith(SAMPLE).state);
      expect(run.state.facts.age.status).toBe('confirmed');
    }
  });

  it('typed input never triggers low confidence, even when empty', () => {
    const next = reduce(startedWith(SAMPLE).state, typed(''), ctx);
    expect(spokenKeys(next.effects)).toEqual(['reask_rephrase', 'ask_age']);
  });

  it('not_allowed / unsupported show typed input and are not failures', () => {
    const state = startedWith(SAMPLE).state;
    const next = reduce(state, { type: 'USER_ERROR', error: { kind: 'not_allowed' } }, ctx);
    expect(next.effects).toEqual([{ type: 'SHOW_INPUT_HELP' }]);
    expect(next.state.consecutiveFailures).toBe(0);
  });

  it('one short answer in another script does not switch; an explicit request does (D58)', () => {
    expect(reduce(startedWith(SAMPLE).state, typed('ముప్పై ఐదు'), ctx).state.lang).toBe('en');
    const next = reduce(startedWith(SAMPLE).state, typed('తెలుగులో మాట్లాడండి'), ctx);
    expect(allEffects({ state: next.state, turns: [next.effects] })).toContainEqual({ type: 'LOG', event: { type: 'language', lang: 'te' } });
    expect(next.state.lang).toBe('te');
    const ask = next.effects.find((e) => e.type === 'SPEAK');
    expect(ask?.type === 'SPEAK' ? ask.line.lang : null).toBe('te');
  });
});

describe('failure counter', () => {
  it('increments, resets on success, offers the helpline at 2 and again only after 2 more', () => {
    const run = play(['yes', A.age, 'yes', 'yes', 'yes', 'yes'].map(typed), startedWith(SAMPLE).state);
    const offered = run.turns.map((t) => spokenKeys(t).includes('helpline_offer'));
    expect(offered).toEqual([false, false, false, true, false, true]);
    expect(run.state.helplineOffered).toBe(true);
    expect(run.state.consecutiveFailures).toBe(0);
  });

  it('a skip is not a failure', () => {
    const run = play([typed(A.dontKnow)], startedWith(SAMPLE).state);
    expect(run.state.consecutiveFailures).toBe(0);
    expect(run.state.skipped).toEqual(['age']);
    expect(spokenKeys(run.turns[0] ?? [])).toEqual(['skip_ack', 'ask_maritalStatus']);
  });
});

describe('confirmation', () => {
  it('extraction never confirms a fact, even a model-provided one', () => {
    const event: SessionEvent = {
      type: 'USER_TRANSCRIPT',
      transcript: { text: 'anything', confidence: 0.9, lang: 'en', channel: 'speech' },
      extraction: {
        facts: { age: 40, maritalStatus: 'widowed', children: { count: 1, ages: [3] }, monthlyIncome: 100, rationCard: false },
        schemeKeywordFound: true,
        lang: 'en',
      },
    };
    const next = reduce(startedWith().state, event, ctx);
    for (const key of FACT_KEYS) expect(next.state.facts[key].status).not.toBe('confirmed');
    expect(next.state.facts.age.status).toBe('heard');
    expect(next.state.currentFact).toBe('age');
  });

  it('asks every deciding fact, in order, even ones already heard', () => {
    const run = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome);
    expect(run.turns.slice(1).map((t) => spokenKeys(t).at(-1))).toEqual([
      'ask_age',
      'ask_maritalStatus',
      'ask_children',
      'ask_landAcres',
      'ask_monthlyIncome',
      'ask_rationCard',
    ]);
  });

  it('re-asks a missing fact only once (D18)', () => {
    const run = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.dontKnow, A.rationCard, A.readbackOk, A.dontKnow);
    expect(run.state.askedMissing).toEqual(['monthlyIncome']);
    expect(run.state.state).toBe('SMS_OFFER');
    expect(run.state.results?.[0]?.outcome).toBe('MAY_QUALIFY');
  });

  it('a late answer to ask_missing updates the results', () => {
    const run = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.dontKnow, A.rationCard, A.readbackOk, A.monthlyIncome);
    expect(run.state.results?.[0]?.outcome).toBe('QUALIFIES');
    expect(run.state.state).toBe('SMS_OFFER');
  });
});

describe('results and SMS offer', () => {
  const offering = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;

  it('speaks one short summary (the cards carry every verdict and rule), then the offer', () => {
    const run = startedWith(SAMPLE, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk);
    const last = run.turns.at(-1) ?? [];
    expect(spokenKeys(last)).toEqual(['results_summary', 'sms_offer']);
    const cards = last.flatMap((e) => (e.type === 'SHOW_RESULTS' ? e.cards : []));
    expect(cards.map((c) => c.headline.key)).toEqual(['result_qualifies', 'result_qualifies', 'result_not', 'result_qualifies', 'result_qualifies']);
  });

  it('yes shows the SMS preview and closes', () => {
    const next = reduce(offering, typed('yes'), ctx);
    const sms = next.effects.find((e) => e.type === 'SHOW_SMS');
    expect(sms?.type === 'SHOW_SMS' ? sms.preview.sent : null).toBe(false);
    expect(spokenKeys(next.effects)).toEqual(['sms_shown', 'goodbye']);
    expect([next.state.state, next.state.closedReason]).toEqual(['CLOSED', 'finished']);
  });

  it('no says goodbye and closes', () => {
    const next = reduce(offering, typed('no'), ctx);
    expect(spokenKeys(next.effects)).toEqual(['goodbye']);
    expect(next.state.state).toBe('CLOSED');
  });

  it('repeat re-speaks the results', () => {
    const next = reduce(offering, typed('repeat'), ctx);
    expect(spokenKeys(next.effects).at(-1)).toBe('sms_offer');
    expect(next.effects.some((e) => e.type === 'SHOW_RESULTS')).toBe(true);
    expect(next.state.state).toBe('SMS_OFFER');
  });

  it('anything else is a failure and repeats the offer', () => {
    const next = reduce(offering, typed('maybe later perhaps'), ctx);
    expect(spokenKeys(next.effects)).toEqual(['sms_offer']);
    expect(next.state.consecutiveFailures).toBe(1);
  });
});

describe('purity', () => {
  it('does not mutate its input and is deterministic', () => {
    const state = deepFreeze(structuredClone(startedWith(SAMPLE).state));
    const first = reduce(state, typed(A.age), ctx);
    const second = reduce(state, typed(A.age), ctx);
    expect(second).toEqual(first);
  });
});
