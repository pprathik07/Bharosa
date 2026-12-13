/**
 * @name readbackMishear.test.ts
 * @functionality A misheard age is caught at the read-back: the recogniser gives 20 where she said 60; the read-back says 20 and skills training qualifies; her correction "age 60" turns it to does not qualify.
 * @layer tests
 * @see docs/decisions.md D45, D65, docs/readback-spec.md
 */
import { describe, expect, it } from 'vitest';
import type { TurnRequest, TurnResponse } from '../../src/conversation/callContract';
import { EMPTY_MANIFEST } from '../../src/conversation/clips';
import { callContext } from '../../server/turn/context';
import { handleTurn } from '../../server/turn/engine';
import { DailyCallCount, SessionStore } from '../../server/turn/sessions';
import caseInputs from '../fixtures/case-inputs.json';

const A = caseInputs.answers;
const SCHEME = 'skills_training';

/** The scheme's age bounds as the data writes them, so this test never repeats a threshold (rule 3). */
function ageBounds(): { min: number; max: number } {
  const scheme = callContext().schemes.find((s) => s.id === SCHEME);
  const conditions = (scheme?.rules ?? []).map((r) => r.condition);
  const bound = (op: string): number | undefined =>
    conditions.flatMap((c) => ('fact' in c && c.fact === 'age' && c.op === op && typeof c.value === 'number' ? [c.value] : []))[0];
  const min = bound('gte');
  const max = bound('lte');
  if (min === undefined || max === undefined) throw new Error(`${SCHEME} has no age range in the data`);
  return { min, max };
}

function caller(sessionId: string): (event: TurnRequest['event']) => TurnResponse {
  const now = (): number => 0;
  const deps = { store: new SessionStore(now), daily: new DailyCallCount(now, 100), ctx: callContext(), clips: EMPTY_MANIFEST, defaultLang: 'en' as const, log: (): void => undefined };
  return (event) => {
    const outcome = handleTurn({ sessionId, lang: 'en', event }, deps);
    if (outcome.status !== 200) throw new Error(`expected 200, got ${String(outcome.status)}`);
    return outcome.body;
  };
}

const say = (text: string): TurnRequest['event'] => ({ type: 'TRANSCRIPT', text, confidence: null, channel: 'speech' });

/** Everything up to the read-back, with the recogniser's "20" standing in for her "60". */
function upToReadback(send: (event: TurnRequest['event']) => TurnResponse, heardAge: string): TurnResponse {
  send({ type: 'START' });
  send(say(caseInputs.sampleSentence));
  send(say(heardAge));
  send(say(A.maritalStatus));
  // With the misheard age, her children's true ages look too old and are asked once; her repeat is kept (D86).
  if (send(say(A.children)).view.currentFact === 'children') send(say(A.children));
  for (const answer of [A.landAcres, A.monthlyIncome]) send(say(answer));
  return send(say(A.rationCard));
}

const verdict = (reply: TurnResponse): string | undefined => reply.view.results?.find((card) => card.schemeId === SCHEME)?.outcome;

describe('a misheard age is caught at the read-back (D65)', () => {
  const { min, max } = ageBounds();
  const HEARD = 20;
  const SAID = 60;

  it('the two ages straddle the scheme range in the data, so the verdict must flip', () => {
    expect(HEARD >= min && HEARD <= max).toBe(true);
    expect(SAID >= min && SAID <= max).toBe(false);
  });

  it('the read-back speaks the misheard age; left alone, skills training qualifies', () => {
    const send = caller('mishear-accepted');
    const readback = upToReadback(send, String(HEARD));
    expect(readback.state).toBe('READBACK');
    // The read-back speaks each fact as a sentence (D94); the age line still carries the misheard number.
    const ageLine = readback.lines.find((line) => line.key === 'readback_age' && line.text.includes(String(HEARD)));
    expect(ageLine).toBeDefined();
    expect(verdict(send(say(A.readbackOk)))).toBe('QUALIFIES');
  });

  it('her correction "age 60" at the read-back turns it to does not qualify', () => {
    const send = caller('mishear-corrected');
    upToReadback(send, String(HEARD));
    const corrected = send(say(`age ${String(SAID)}`));
    expect(corrected.view.facts.find((row) => row.fact === 'age')?.confirmed).toContain(String(SAID));
    expect(verdict(send(say(A.readbackOk)))).toBe('DOES_NOT_QUALIFY');
  });
});
