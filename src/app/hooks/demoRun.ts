/**
 * @name demoRun.ts
 * @functionality Keeps the timers of a scripted demo answer so typing, a mic stop or a new start cancels it, and after her typed answer points the script at the answer for the question now open.
 * @layer app (UI)
 * @see docs/decisions.md D33, D109 (5)
 */
import type { StateName } from '../../domain/outputs';
import type { FactKey } from '../../domain/types';
import type { DemoState } from './sessionView';

export interface DemoTimers {
  schedule: (fn: () => void, ms: number) => void;
  /** Call when the scripted answer has been delivered: nothing is in flight any more. */
  done: () => void;
  /** Clears every pending timer; true if a scripted answer was still in flight. */
  cancel: () => boolean;
}

export function createDemoTimers(set: (fn: () => void, ms: number) => number, clear: (id: number) => void): DemoTimers {
  let ids: number[] = [];
  return {
    schedule: (fn, ms) => {
      ids.push(set(fn, ms));
    },
    done: () => {
      ids = [];
    },
    cancel: () => {
      const inFlight = ids.length > 0;
      ids.forEach(clear);
      ids = [];
      return inFlight;
    },
  };
}

/** Names the open question, so the hook can tell whether her typed answer moved the call on. */
export function questionOf(stateName: StateName, currentFact: FactKey | null): string {
  return `${stateName}:${currentFact ?? ''}`;
}

/**
 * After her typed answer, the script points at the answer for whatever question is now open.
 * A cancelled scripted answer was counted when it started: if her answer was taken, it stands in for
 * that one; if not, the cancelled one is played again next tap. With none in flight, an answer that
 * was taken skips the scripted answer she gave herself.
 */
export function demoAfterTyped(demo: DemoState, inFlight: boolean, moved: boolean): DemoState {
  if (demo.path === null) return demo;
  const step = moved ? (inFlight ? demo.step : demo.step + 1) : inFlight ? Math.max(0, demo.step - 1) : demo.step;
  return step === demo.step ? demo : { ...demo, step };
}
