/**
 * @name screenSlips.test.ts
 * @functionality Screen slips reproduced in the browser: the stepper after a stop, and the stale "I heard" echo on results (D89).
 * @layer test
 * @see src/app/components/Stepper.tsx, src/app/hooks/sessionView.ts, docs/decisions.md D89
 */
import { describe, expect, it } from 'vitest';
import { stepStatuses } from '../../src/app/components/Stepper';
import { nextEcho } from '../../src/app/hooks/sessionView';

describe('stepper (D89)', () => {
  it('follows the call: talk, confirm, results', () => {
    expect(stepStatuses('DESCRIBE', false)).toEqual(['current', 'todo', 'todo']);
    expect(stepStatuses('CONFIRM_FACT', false)).toEqual(['done', 'current', 'todo']);
    expect(stepStatuses('READBACK', false)).toEqual(['done', 'current', 'todo']);
    expect(stepStatuses('RESULTS', true)).toEqual(['done', 'done', 'current']);
    expect(stepStatuses('CLOSED', true)).toEqual(['done', 'done', 'current']);
  });

  it('a call stopped before any result leaves no step lit', () => {
    expect(stepStatuses('CLOSED', false)).toEqual(['done', 'todo', 'todo']);
  });
});

describe('"I heard" echo (D89)', () => {
  const echo = { fact: 'rationCard', quote: 'yes I have a ration card' } as const;

  it('shows the answer just confirmed, and keeps it while answers are being taken', () => {
    expect(nextEcho(null, echo, false, 'CONFIRM_FACT')).toEqual(echo);
    expect(nextEcho(echo, null, false, 'CONFIRM_FACT')).toEqual(echo);
    expect(nextEcho(echo, null, false, 'READBACK')).toEqual(echo);
  });

  it('is cleared on results, the SMS offer, a closed call and a reopened question', () => {
    for (const state of ['RESULTS', 'SMS_OFFER', 'SMS_PREVIEW', 'CLOSED'] as const) expect(nextEcho(echo, null, false, state), state).toBeNull();
    expect(nextEcho(echo, echo, false, 'RESULTS')).toBeNull();
    expect(nextEcho(echo, null, true, 'CONFIRM_FACT')).toBeNull();
  });
});
