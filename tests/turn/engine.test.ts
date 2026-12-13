/**
 * @name engine.test.ts
 * @functionality The turn service's event mapping: a scripted call reaches results through the read-back, a bare yes is refused, silence, caps and sessions.
 * @layer tests
 * @see docs/voice-call.md (event mapping), docs/decisions.md D46, D51, D61
 */
import { describe, expect, it } from 'vitest';
import type { TurnRequest, TurnResponse } from '../../src/conversation/callContract';
import { TurnResponseSchema } from '../../src/conversation/callContract';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import type { LogEvent } from '../../src/ports/logger';
import { callContext } from '../../server/turn/context';
import type { TurnDeps } from '../../server/turn/engine';
import { handleTurn, toCallLine } from '../../server/turn/engine';
import { DailyCallCount, MAX_LIVE_SESSIONS, SESSION_IDLE_MS, SessionStore } from '../../server/turn/sessions';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;

function harness(maxCalls = 100): { deps: TurnDeps; logs: LogEvent[]; clock: { t: number } } {
  const clock = { t: 0 };
  const logs: LogEvent[] = [];
  const now = (): number => clock.t;
  const deps: TurnDeps = {
    store: new SessionStore(now),
    daily: new DailyCallCount(now, maxCalls),
    ctx: callContext(),
    clips: EMPTY_MANIFEST,
    defaultLang: 'en',
    log: (e) => logs.push(e),
  };
  return { deps, logs, clock };
}

function send(deps: TurnDeps, event: TurnRequest['event'], sessionId = 'room-1'): TurnResponse {
  const outcome = handleTurn({ sessionId, lang: 'en', event }, deps);
  if (outcome.status !== 200) throw new Error(`expected 200, got ${String(outcome.status)}`);
  expect(TurnResponseSchema.safeParse(outcome.body).success).toBe(true);
  return outcome.body;
}

const say = (text: string): TurnRequest['event'] => ({ type: 'TRANSCRIPT', text, confidence: null, channel: 'speech' });
const keys = (r: TurnResponse): string[] => r.lines.map((l) => l.key);

describe('a scripted call through /turn', () => {
  it('START says the disclosure first, then the greeting', () => {
    const { deps } = harness();
    const start = send(deps, { type: 'START' });
    expect(keys(start)[0]).toBe('call_disclosure');
    expect(keys(start)).toContain('greeting');
    expect(start.notice.key).toBe('call_service_down');
    expect(start.end).toBe(false);
  });

  it('reaches the results through the read-back, refusing a bare yes on the way', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    send(deps, say(caseInputs.sampleSentence));
    for (const answer of [A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome]) send(deps, say(answer));
    const bareYes = send(deps, say('yes'));
    expect(bareYes.state).toBe('CONFIRM_FACT');
    expect(bareYes.view.currentFact).toBe('rationCard');
    expect(keys(bareYes)).toContain('reask_value');
    const readback = send(deps, say(A.rationCard));
    expect(readback.state).toBe('READBACK');
    const results = send(deps, say(A.readbackOk));
    expect(results.view.results).toHaveLength(5);
    // D123: the summary, then a verdict only for schemes she qualifies or may qualify for.
    expect(keys(results)[0]).toBe('results_summary');
    expect(keys(results)).not.toContain('call_result_not');
    expect(results.view.facts.length).toBeGreaterThan(0);
  });

  it('silence at the read-back means no correction and goes to the results', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    send(deps, say(caseInputs.sampleSentence));
    for (const answer of [A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard]) send(deps, say(answer));
    expect(send(deps, { type: 'NO_REPLY' }).view.results).toHaveLength(5);
  });

  it('two silences in a row elsewhere end the call politely and drop the session', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    expect(send(deps, { type: 'NO_REPLY' }).end).toBe(false);
    const second = send(deps, { type: 'NO_REPLY' });
    expect(keys(second)).toEqual(['call_silence_close']);
    expect(second.end).toBe(true);
    expect(handleTurn({ sessionId: 'room-1', event: { type: 'NO_REPLY' } }, deps).status).toBe(404);
  });

  it('speech resets the silence count', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    send(deps, { type: 'NO_REPLY' });
    send(deps, say(caseInputs.sampleSentence));
    expect(send(deps, { type: 'NO_REPLY' }).end).toBe(false);
  });
});

describe('failures and caps', () => {
  it('a failed recogniser asks her to type', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    expect(keys(send(deps, { type: 'ERROR', kind: 'stt' }))).toEqual(['call_cant_hear']);
  });

  it('TIME_UP says the time-up line and ends; END ends silently', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    const up = send(deps, { type: 'TIME_UP' });
    expect([keys(up), up.end]).toEqual([['call_time_up'], true]);
    send(deps, { type: 'START' }, 'room-2');
    expect(send(deps, { type: 'END' }, 'room-2')).toMatchObject({ lines: [], end: true });
  });

  it('every reply that ends the call shows the closed state, so the page reads it as an end, not a drop', () => {
    const { deps } = harness(2);
    send(deps, { type: 'START' }, 'time');
    expect(send(deps, { type: 'TIME_UP' }, 'time').view.state).toBe('CLOSED');
    send(deps, { type: 'START' }, 'quiet');
    send(deps, { type: 'NO_REPLY' }, 'quiet');
    expect(send(deps, { type: 'NO_REPLY' }, 'quiet').view.state).toBe('CLOSED');
    expect(send(deps, { type: 'START' }, 'capped').view.state).toBe('CLOSED');
  });

  it("over the day's call cap, START speaks one line and keeps no session; the next day starts again", () => {
    const { deps, clock } = harness(1);
    send(deps, { type: 'START' }, 'first');
    send(deps, { type: 'END' }, 'first');
    const capped = send(deps, { type: 'START' }, 'second');
    expect([keys(capped), capped.end]).toEqual([['call_cap_reached'], true]);
    expect(deps.store.size).toBe(0);
    clock.t += 24 * 60 * 60 * 1000;
    expect(keys(send(deps, { type: 'START' }, 'third'))[0]).toBe('call_disclosure');
  });

  it('an unknown session is 404, and a call over the live cap is refused as busy', () => {
    const { deps } = harness();
    expect(handleTurn({ sessionId: 'nobody', event: { type: 'NO_REPLY' } }, deps)).toEqual({ status: 404, body: { error: 'no_session' } });
    for (let i = 0; i < MAX_LIVE_SESSIONS; i += 1) send(deps, { type: 'START' }, `room-${String(i)}`);
    expect(handleTurn({ sessionId: 'one-more', event: { type: 'START' } }, deps)).toEqual({ status: 503, body: { error: 'busy' } });
  });

  it('an idle call expires after 10 minutes', () => {
    const { deps, clock } = harness();
    send(deps, { type: 'START' });
    clock.t += SESSION_IDLE_MS + 1;
    expect(handleTurn({ sessionId: 'room-1', event: { type: 'NO_REPLY' } }, deps).status).toBe(404);
  });
});

describe('privacy (N8)', () => {
  it('logs hold state names, fact names and rule IDs, never what she said', () => {
    const { deps, logs } = harness();
    send(deps, { type: 'START' });
    send(deps, say('My husband passed away, I am 47 years old and earn 6000 a month'));
    const text = JSON.stringify(logs);
    expect(logs.length).toBeGreaterThan(0);
    expect(text).not.toMatch(/47|6000|husband/);
  });
});

describe('script purity on the call (D58 (5), D63)', () => {
  it('marks a line that mixes Telugu and Devanagari as not to be spoken, and every other line as speakable', () => {
    const line = (text: string): ReturnType<typeof toCallLine> =>
      toCallLine({ key: 'greeting', lang: 'te', text, params: {}, fallbackLanguageUsed: false }, EMPTY_MANIFEST);
    expect(line('నమస్కారం Bharosa 62').speak).toBe(true);
    expect(line('नमस्ते Bharosa').speak).toBe(true);
    expect(line('నమస్కారం नमस्ते').speak).toBe(false);
  });

  it('sends the flag on every line of a real call', () => {
    const { deps } = harness();
    const reply = handleTurn({ sessionId: 'purity', lang: 'te', event: { type: 'START' } }, deps);
    expect(reply.status).toBe(200);
    if (reply.status !== 200) return;
    expect(reply.body.lines.length).toBeGreaterThan(0);
    for (const line of reply.body.lines) expect(line.speak).toBe(true);
  });
});

describe('typed answers on the call (rule 6, D64)', () => {
  it('a typed answer is never treated as unclear, whatever confidence comes with it', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    send(deps, say(caseInputs.sampleSentence));
    const typedAge = send(deps, { type: 'TRANSCRIPT', text: A.age, confidence: 0.2, channel: 'typed' });
    expect(keys(typedAge)).not.toContain('low_confidence');
    expect(typedAge.view.facts.find((r) => r.fact === 'age')?.status).toBe('confirmed');
  });

  it('the same answer spoken with that confidence is unclear (the check above is not vacuous)', () => {
    const { deps } = harness();
    send(deps, { type: 'START' });
    send(deps, say(caseInputs.sampleSentence));
    expect(keys(send(deps, { type: 'TRANSCRIPT', text: A.age, confidence: 0.2, channel: 'speech' }))).toContain('low_confidence');
  });
});
