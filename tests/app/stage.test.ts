/**
 * @name stage.test.ts
 * @functionality The stage's pure parts: the voice orb's state and words in the browser flow and on a call, the progress bar's step and count, and the agent activity read from LiveKit.
 * @layer test
 * @see docs/decisions.md D109 (2, 4), src/app/components/orbState.ts, src/app/components/progress.ts
 */
import { describe, expect, it } from 'vitest';
import { agentActivity } from '../../src/app/call/liveSpeech';
import type { BrowserSignals } from '../../src/app/components/orbState';
import { browserOrb, callOrb } from '../../src/app/components/orbState';
import { progressOf, settledFacts } from '../../src/app/components/progress';
import type { FactsTableRow } from '../../src/domain/outputs';
import type { FactKey } from '../../src/domain/types';

const quiet: BrowserSignals = { stateName: 'CONFIRM_FACT', listening: false, speaking: false, thinking: false, micUsable: true };

describe('browser orb (D109 (2))', () => {
  it('names each state with words, never colour alone', () => {
    expect(browserOrb({ ...quiet, listening: true })).toEqual({ state: 'listening', labelKey: 'ui_mic_listening' });
    expect(browserOrb({ ...quiet, speaking: true })).toEqual({ state: 'speaking', labelKey: 'ui_speaking' });
    expect(browserOrb({ ...quiet, thinking: true })).toEqual({ state: 'thinking', labelKey: 'ui_thinking' });
    expect(browserOrb(quiet)).toEqual({ state: 'paused', labelKey: 'ui_mic_tap' });
    expect(browserOrb({ ...quiet, micUsable: false })).toEqual({ state: 'help', labelKey: 'ui_mic_off' });
    expect(browserOrb({ ...quiet, stateName: 'CLOSED', speaking: true })).toEqual({ state: 'ended', labelKey: 'ui_end_title' });
  });

  it('shows Bharosa speaking even to a caller who types with the mic blocked', () => {
    expect(browserOrb({ ...quiet, speaking: true, micUsable: false }).state).toBe('speaking');
  });

  it('thinking wins while an answer is being read, so the orb never looks idle', () => {
    expect(browserOrb({ ...quiet, thinking: true, listening: true, speaking: true }).state).toBe('thinking');
  });
});

describe('call orb (D72, D109 (2))', () => {
  it('follows the agent while the call is live', () => {
    expect(callOrb({ phase: 'live', agent: 'speaking', micOn: true }).state).toBe('speaking');
    expect(callOrb({ phase: 'live', agent: 'thinking', micOn: true })).toEqual({ state: 'thinking', labelKey: 'ui_thinking' });
    expect(callOrb({ phase: 'live', agent: 'listening', micOn: true })).toEqual({ state: 'listening', labelKey: 'ui_call_agent_listening' });
    expect(callOrb({ phase: 'live', agent: 'other', micOn: true }).state).toBe('listening');
  });

  it('asks her to type when the microphone is off (D68), unless Bharosa is talking', () => {
    expect(callOrb({ phase: 'live', agent: 'listening', micOn: false })).toEqual({ state: 'help', labelKey: 'ui_mic_off' });
    expect(callOrb({ phase: 'live', agent: 'speaking', micOn: false }).state).toBe('speaking');
  });

  it('connecting reads as thinking, and every final failure as needs help', () => {
    expect(callOrb({ phase: 'connecting', agent: 'other', micOn: true })).toEqual({ state: 'thinking', labelKey: 'ui_call_connecting' });
    for (const phase of ['dropped', 'no_agent', 'error', 'unavailable'] as const) expect(callOrb({ phase, agent: 'other', micOn: true }).state, phase).toBe('help');
    expect(callOrb({ phase: 'ended', agent: 'other', micOn: true }).state).toBe('ended');
  });
});

describe('agent activity from lk.agent.state', () => {
  it('reads the three working states and treats the rest as other', () => {
    expect(agentActivity({ 'lk.agent.state': 'thinking' })).toBe('thinking');
    expect(agentActivity({ 'lk.agent.state': 'speaking' })).toBe('speaking');
    expect(agentActivity({ 'lk.agent.state': 'listening' })).toBe('listening');
    expect(agentActivity({ 'lk.agent.state': 'initializing' })).toBe('other');
    expect(agentActivity({})).toBe('other');
  });
});

describe('progress bar (D109 (4))', () => {
  const required: FactKey[] = ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];
  const confirmed = (fact: FactKey): FactsTableRow => ({ fact, status: 'confirmed', heard: null, confirmed: 'x', overridden: false });
  const heard = (fact: FactKey): FactsTableRow => ({ fact, status: 'heard', heard: 'x', confirmed: null, overridden: false });

  it('counts confirmed and skipped facts, never heard ones', () => {
    expect(settledFacts(required, [confirmed('age'), heard('children')], ['landAcres'])).toBe(2);
  });

  it('is empty while she talks, counts while she confirms, and is full with results', () => {
    expect(progressOf('DESCRIBE', false, required, [heard('age')], [])).toEqual({ step: 0, settled: 0, total: 6, percent: 0 });
    expect(progressOf('CONFIRM_FACT', false, required, [confirmed('age'), confirmed('maritalStatus'), confirmed('children')], [])).toEqual({
      step: 1,
      settled: 3,
      total: 6,
      percent: 50,
    });
    expect(progressOf('READBACK', false, required, required.map(confirmed), []).percent).toBe(100);
    expect(progressOf('SMS_OFFER', true, required, [], [])).toEqual({ step: 2, settled: 0, total: 6, percent: 100 });
  });
});
