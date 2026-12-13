/**
 * @name demoRun.test.ts
 * @functionality The demo-path bug (D109 (5)): a scripted answer that is still "listening" when she types must never land on the next question, and after her typed answer the script points at the answer for whatever question is open, so the next tap neither replays a stale answer nor skips one.
 * @layer test
 * @see src/app/hooks/demoRun.ts, src/app/hooks/useSession.ts
 */
import { describe, expect, it } from 'vitest';
import { createDemoTimers, demoAfterTyped, questionOf } from '../../src/app/hooks/demoRun';
import type { DemoState } from '../../src/app/hooks/sessionView';

/** A hand-driven clock so the test never waits. */
function fakeClock(): { set: (fn: () => void, ms: number) => number; clear: (id: number) => void; run: () => void } {
  const pending = new Map<number, () => void>();
  let next = 1;
  return {
    set: (fn) => {
      pending.set(next, fn);
      return next++;
    },
    clear: (id) => {
      pending.delete(id);
    },
    run: () => {
      for (const fn of [...pending.values()]) fn();
      pending.clear();
    },
  };
}

describe('demo timers', () => {
  it('a typed answer cancels the scripted answer still in flight', () => {
    const clock = fakeClock();
    const timers = createDemoTimers(clock.set, clock.clear);
    const said: string[] = [];
    timers.schedule(() => said.push('scripted answer'), 1500);
    expect(timers.cancel()).toBe(true);
    clock.run();
    expect(said).toEqual([]);
  });

  it('reports nothing in flight once the scripted answer has played', () => {
    const clock = fakeClock();
    const timers = createDemoTimers(clock.set, clock.clear);
    const said: string[] = [];
    timers.schedule(() => said.push('scripted answer'), 1500);
    clock.run();
    timers.done();
    expect(said).toEqual(['scripted answer']);
    expect(timers.cancel()).toBe(false);
  });
});

describe('demoAfterTyped', () => {
  const demo: DemoState = { path: 'happy', step: 2, micBlocked: false };

  it('her answer moved the call on, none in flight: the script skips the answer she gave', () => {
    expect(demoAfterTyped(demo, false, true).step).toBe(3);
  });

  it('her answer moved the call on, one cancelled: that one was already counted', () => {
    expect(demoAfterTyped(demo, true, true).step).toBe(2);
  });

  it('her answer was not taken, one cancelled: the next tap plays the cancelled answer again, for the same question', () => {
    expect(demoAfterTyped(demo, true, false).step).toBe(1);
  });

  it('her answer was not taken, none in flight: the script stays where it is', () => {
    expect(demoAfterTyped(demo, false, false).step).toBe(2);
  });

  it('leaves the state alone with no demo path chosen', () => {
    const none: DemoState = { path: null, step: 0, micBlocked: false };
    expect(demoAfterTyped(none, false, true)).toBe(none);
  });
});

describe('questionOf', () => {
  it('changes when the open question changes, not otherwise', () => {
    expect(questionOf('CONFIRM_FACT', 'age')).toBe(questionOf('CONFIRM_FACT', 'age'));
    expect(questionOf('CONFIRM_FACT', 'age')).not.toBe(questionOf('CONFIRM_FACT', 'children'));
    expect(questionOf('CONFIRM_FACT', null)).not.toBe(questionOf('READBACK', null));
  });
});
