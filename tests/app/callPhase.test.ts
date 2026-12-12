/**
 * @name callPhase.test.ts
 * @functionality The call page's phases: a hang-up ends, a lost room or an early exit by Bharosa is a drop, and nothing restarts a dropped call by itself.
 * @layer tests
 * @see src/app/call/callPhase.ts, docs/decisions.md D64
 */
import { describe, expect, it } from 'vitest';
import type { CallPhase, CallPhaseEvent } from '../../src/app/call/callPhase';
import { CALL_PHASES, nextCallPhase } from '../../src/app/call/callPhase';

const run = (events: readonly CallPhaseEvent[], from: CallPhase = 'idle'): CallPhase => events.reduce(nextCallPhase, from);

describe('call page phases (D64)', () => {
  it('starts, connects and ends when she hangs up', () => {
    expect(run([{ type: 'START' }])).toBe('connecting');
    expect(run([{ type: 'START' }, { type: 'CONNECTED' }])).toBe('live');
    expect(run([{ type: 'START' }, { type: 'CONNECTED' }, { type: 'HUNG_UP' }])).toBe('ended');
  });

  it('a room lost after her own hang-up is still an ordinary end', () => {
    expect(run([{ type: 'START' }, { type: 'CONNECTED' }, { type: 'HUNG_UP' }, { type: 'ROOM_LOST' }])).toBe('ended');
  });

  it('a room lost while live or connecting is a drop', () => {
    expect(run([{ type: 'ROOM_LOST' }], 'live')).toBe('dropped');
    expect(run([{ type: 'ROOM_LOST' }], 'connecting')).toBe('dropped');
  });

  it('Bharosa leaving after the session closed is an end; leaving before it is a drop', () => {
    expect(run([{ type: 'AGENT_LEFT', finished: true }], 'live')).toBe('ended');
    expect(run([{ type: 'AGENT_LEFT', finished: false }], 'live')).toBe('dropped');
  });

  it('a failed connection is an error, and a down turn service says so', () => {
    expect(run([{ type: 'START' }, { type: 'CONNECT_FAILED' }])).toBe('error');
    expect(run([{ type: 'SERVICE_DOWN' }], 'live')).toBe('unavailable');
    expect(run([{ type: 'SERVICE_DOWN' }, { type: 'AGENT_LEFT', finished: false }], 'live')).toBe('unavailable');
  });

  it('nothing restarts a dropped, failed or unavailable call: no loops', () => {
    for (const stuck of ['dropped', 'error', 'unavailable'] as const) {
      for (const event of [{ type: 'START' }, { type: 'CONNECTED' }, { type: 'ROOM_LOST' }, { type: 'AGENT_LEFT', finished: true }] as const) {
        expect(nextCallPhase(stuck, event)).toBe(stuck);
      }
    }
  });

  it('a late "connected" after a hang-up does not bring the call back', () => {
    expect(run([{ type: 'START' }, { type: 'HUNG_UP' }, { type: 'CONNECTED' }])).toBe('ended');
  });

  it('only an ended call can be started again, by her own tap', () => {
    const restartable = CALL_PHASES.filter((phase) => nextCallPhase(phase, { type: 'START' }) !== phase);
    expect(restartable).toEqual(['idle', 'ended']);
  });
});
