/**
 * @name answerChips.ts
 * @functionality Which tap-to-answer chips each question offers; every chip text is a value.
 * @layer conversation (pure)
 * @see D32
 */
import type { PhraseKey, StateName } from '../domain/outputs';
import type { FactKey } from '../domain/types';

// Each chip's text is a full value statement from the lexicon, so tapping one confirms by value,
// never by a bare "yes" (AGENTS.md rule 4). tests/conversation/answerChips.test.ts proves every chip parses.
const FACT_CHIPS: Readonly<Record<FactKey, readonly PhraseKey[]>> = {
  age: [],
  maritalStatus: ['chip_widowed', 'chip_married', 'chip_single'],
  children: ['chip_no_children'],
  landAcres: ['chip_no_land'],
  monthlyIncome: [],
  rationCard: ['chip_has_card', 'chip_no_card'],
  occupation: [],
};

const SMS_CHIPS: readonly PhraseKey[] = ['chip_sms_yes', 'chip_sms_no', 'chip_repeat'];

export function answerChips(state: StateName, currentFact: FactKey | null): readonly PhraseKey[] {
  if (state === 'CONFIRM_FACT' && currentFact !== null) return [...FACT_CHIPS[currentFact], 'chip_dont_know'];
  if (state === 'SMS_OFFER' || state === 'RESULTS') return SMS_CHIPS;
  return [];
}

/** Facts answered with digits get a numeric keyboard on phones. */
export function expectsNumber(fact: FactKey | null): boolean {
  return fact === 'age' || fact === 'monthlyIncome' || fact === 'landAcres';
}
