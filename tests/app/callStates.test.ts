/**
 * @name callStates.test.ts
 * @functionality The call page tells "keys missing", "turn service down" and "Bharosa never joined" apart, and never shows an empty call (D83).
 * @layer test
 * @see server/callRoutes.ts, src/app/call/useCallStatus.ts, src/app/call/callPhase.ts, docs/decisions.md D83
 */
import { describe, expect, it } from 'vitest';
import { callConfig, callStatus } from '../../server/callRoutes';
import { nextCallPhase } from '../../src/app/call/callPhase';
import { NOT_READY, blockerNotice, readCallStatus } from '../../src/app/call/useCallStatus';

const KEYS = { LIVEKIT_URL: 'wss://example.invalid', LIVEKIT_API_KEY: 'key', LIVEKIT_API_SECRET: 'secret' };
const up = (): Promise<Response> => Promise.resolve(new Response('{}', { status: 200 }));
const down = (): Promise<Response> => Promise.reject(new Error('down'));

describe('call states (D83)', () => {
  it('names the blocker: keys first, then the turn service', async () => {
    expect((await callStatus(callConfig(KEYS), up)).blocker).toBe('keys');
    expect((await callStatus(callConfig({ CALL_ENABLED: 'true' }), up)).blocker).toBe('keys');
    expect((await callStatus(callConfig({ ...KEYS, CALL_ENABLED: 'true' }), down)).blocker).toBe('turn');
    expect((await callStatus(callConfig({ ...KEYS, CALL_ENABLED: 'true' }), up)).blocker).toBeNull();
  });

  it('the agent wait is 15 seconds unless set to a positive whole number', async () => {
    const wait = async (value?: string): Promise<number> => (await callStatus(callConfig({ ...KEYS, CALL_AGENT_WAIT_SECONDS: value }), up)).agentWaitSeconds;
    expect(await wait()).toBe(15);
    expect(await wait(' 25 ')).toBe(25);
    for (const bad of ['0', '-3', 'abc', '2.5']) expect(await wait(bad), bad).toBe(15);
  });

  it('the page reads the status safely; no route reads as keys missing', () => {
    expect(readCallStatus(null)).toEqual(NOT_READY);
    expect(NOT_READY.blocker).toBe('keys');
    expect(readCallStatus({ enabled: true, livekitKeys: true, turnService: false, ready: false, blocker: 'turn', agentWaitSeconds: 20 })).toMatchObject({ blocker: 'turn', agentWaitSeconds: 20 });
    expect(readCallStatus({ ready: false, blocker: 'nonsense' })).toEqual(NOT_READY);
  });

  it('the page and the header name the same blocker', () => {
    expect(blockerNotice('keys')).toBe('ui_call_needs_keys');
    expect(blockerNotice('turn')).toBe('ui_call_turn_down');
  });

  it('no agent within the wait ends a live call with the no-agent notice; it never restarts', () => {
    expect(nextCallPhase('live', { type: 'AGENT_TIMEOUT' })).toBe('no_agent');
    expect(nextCallPhase('connecting', { type: 'AGENT_TIMEOUT' })).toBe('no_agent');
    expect(nextCallPhase('ended', { type: 'AGENT_TIMEOUT' })).toBe('ended');
    for (const event of [{ type: 'START' }, { type: 'CONNECTED' }, { type: 'AGENT_LEFT', finished: true }] as const) expect(nextCallPhase('no_agent', event)).toBe('no_agent');
  });
});
