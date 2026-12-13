/**
 * @name callGoAhead.test.ts
 * @functionality The call page's "all correct" button: shown only at the read-back of a live call, and its text in each language takes the call's read-back to the results with no fact changed.
 * @layer tests
 * @see src/app/call/callPhase.ts, src/app/call/CallStage.tsx, docs/decisions.md D118
 */
import { describe, expect, it } from 'vitest';
import { showsGoAhead } from '../../src/app/call/callPhase';
import { CALL_PHASES } from '../../src/app/call/callPhase';
import { label } from '../../src/app/components/text';
import { reduce } from '../../src/conversation/machine';
import type { StateName } from '../../src/domain/outputs';
import type { Lang } from '../../src/domain/types';
import { machineContext, startedWith, typed } from '../../src/testcases/session';

const STATES: readonly StateName[] = ['GREETING', 'DESCRIBE', 'CONFIRM_FACT', 'READBACK', 'RESULTS', 'SMS_OFFER', 'SMS_PREVIEW', 'CLOSED'];

describe('when the go-ahead button shows (D118)', () => {
  it('only at the read-back of a live call', () => {
    for (const phase of CALL_PHASES) {
      for (const state of STATES) expect(showsGoAhead(phase, state), `${phase} ${state}`).toBe(phase === 'live' && state === 'READBACK');
      expect(showsGoAhead(phase, null)).toBe(false);
    }
  });
});

describe('a tap on the call goes ahead in every language (D118)', () => {
  const atReadback = startedWith("My husband passed away last year, I have two children, I work in people's homes", '39', 'widowed', 'two children aged 10 and 8', '2 acres', '6000', 'I have a ration card').state;

  it.each<Lang>(['te', 'hi', 'en'])('%s: the button text reaches the results and changes no fact', (lang) => {
    expect(atReadback.state).toBe('READBACK');
    const before = { ...atReadback, lang };
    const after = reduce(before, typed(label('chip_go_ahead', lang)), machineContext('call')).state;
    expect(after.results).not.toBeNull();
    expect(after.facts).toEqual(before.facts);
  });
});
