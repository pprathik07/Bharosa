/**
 * @name answerChips.test.ts
 * @functionality Every answer chip confirms by value; rule trace shows what she said.
 * @layer tests
 * @see D32
 */
import { describe, expect, it } from 'vitest';
import { answerChips } from '../../src/conversation/answerChips';
import { parseAnswer } from '../../src/conversation/confirmAnswer';
import { reduce } from '../../src/conversation/machine';
import { phrase } from '../../src/conversation/phrases';
import { resultCards } from '../../src/conversation/outputs';
import type { FactKey } from '../../src/domain/types';
import { machineContext, startedWith, typed } from '../../src/testcases/session';
import caseInputs from '../fixtures/case-inputs.json';
import { LEXICON } from '../fixtures/lexicon';

const A = caseInputs.answers;
const ASKED: FactKey[] = ['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard'];

describe('answer chips confirm by value', () => {
  for (const lang of ['en', 'te', 'hi'] as const) {
    for (const fact of ASKED) {
      for (const key of answerChips('CONFIRM_FACT', fact)) {
        it(`${lang} ${fact}: '${key}' parses as a value or a skip, never invalid`, () => {
          const result = parseAnswer(fact, phrase(key, lang).text, LEXICON);
          if (key === 'chip_dont_know') expect(result.kind).toBe('skip');
          else expect(result).toMatchObject({ kind: 'value', fact });
        });
      }
    }
  }

  it('offers no chips before the call and no yes-chip for a deciding fact', () => {
    expect(answerChips('GREETING', null)).toEqual([]);
    expect(answerChips('DESCRIBE', null)).toEqual([]);
    for (const fact of ASKED) expect(answerChips('CONFIRM_FACT', fact)).not.toContain('chip_sms_yes');
  });
});

describe('SMS offer chips', () => {
  const offering = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.monthlyIncome, A.rationCard, A.readbackOk).state;
  const ctx = machineContext();

  for (const lang of ['en', 'te'] as const) {
    it(`${lang}: yes shows the SMS, no closes, repeat repeats`, () => {
      const yes = reduce(offering, typed(phrase('chip_sms_yes', lang).text), ctx);
      expect(yes.effects.some((e) => e.type === 'SHOW_SMS')).toBe(true);
      const no = reduce(offering, typed(phrase('chip_sms_no', lang).text), ctx);
      expect([no.state.state, no.state.closedReason]).toEqual(['CLOSED', 'finished']);
      expect(no.effects.some((e) => e.type === 'SHOW_SMS')).toBe(false);
      const again = reduce(offering, typed(phrase('chip_repeat', lang).text), ctx);
      expect(again.state.state).toBe('SMS_OFFER');
      expect(again.effects.some((e) => e.type === 'SHOW_RESULTS')).toBe(true);
    });
  }
});

describe('rule trace on result cards', () => {
  it('shows what she said for each rule, and nothing for an unanswered one', () => {
    const run = startedWith(caseInputs.sampleSentence, A.age, A.maritalStatus, A.children, A.landAcres, A.dontKnow, A.rationCard, A.readbackOk);
    const ctx = machineContext();
    const [widow] = resultCards(run.state.results ?? [], ctx.schemes, run.state.facts, 'en', phrase);
    expect(widow?.outcome).toBe('MAY_QUALIFY');
    expect(widow?.matchedRules).toEqual([
      { id: 'R1', description: 'You are widowed', fact: 'maritalStatus', value: 'widowed' },
      { id: 'R2', description: 'You are 18 or older', fact: 'age', value: '35' },
    ]);
    expect(widow?.unknownRules).toEqual([{ id: 'R3', description: 'Your monthly income is under 10000 rupees', fact: 'monthlyIncome', value: null }]);
  });
});
