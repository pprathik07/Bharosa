/**
 * @name logs.test.ts
 * @functionality Proves logs hold no fact values, names, numbers or transcripts.
 * @layer tests
 * @see D9
 */
import { describe, expect, it } from 'vitest';
import { allEffects, startedWith } from '../src/testcases/session';
import caseInputs from './fixtures/case-inputs.json';

const A = caseInputs.answers;

describe('logs hold no personal data (D9)', () => {
  it('a full session logs no fact values, numbers or transcript text', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.childrenCorrected, A.monthlyIncome, A.rationCard, 'yes');
    const logs = allEffects(run).flatMap((e) => (e.type === 'LOG' ? [e.event] : []));
    expect(logs.length).toBeGreaterThan(10);
    const serialized = JSON.stringify(logs);
    for (const forbidden of ['35', '6000', '12', 'widowed', 'domestic', caseInputs.sampleSentence, A.rationCard, A.childrenCorrected, 'husband']) {
      expect(serialized).not.toContain(forbidden);
    }
  });

  it('only known event shapes appear', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, 'stop');
    for (const effect of allEffects(run)) {
      if (effect.type !== 'LOG') continue;
      const allowed = new Set(['type', 'from', 'to', 'fact', 'status', 'schemeId', 'ruleId', 'outcome', 'kind', 'lang']);
      for (const key of Object.keys(effect.event)) expect(allowed).toContain(key);
    }
  });
});
