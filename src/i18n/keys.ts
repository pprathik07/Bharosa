/**
 * @name keys.ts
 * @functionality Shared phrase-key maps: question, fact-name and outcome keys.
 * @layer i18n
 * @see docs/conversation-flow.md §9
 */
import type { FactKey, SchemeOutcome } from '../domain/types';
import type { PhraseKey } from '../domain/outputs';

export { PHRASE_KEYS } from '../domain/outputs';
export type { PhraseKey, PhraseParams } from '../domain/outputs';

/** The question for each fact; occupation is never asked (D5). */
export const ASK_KEYS: Readonly<Record<FactKey, PhraseKey | null>> = {
  age: 'ask_age',
  maritalStatus: 'ask_maritalStatus',
  children: 'ask_children',
  landAcres: 'ask_landAcres',
  monthlyIncome: 'ask_monthlyIncome',
  rationCard: 'ask_rationCard',
  occupation: null,
};

export const FACT_NAME_KEYS: Readonly<Record<FactKey, PhraseKey>> = {
  age: 'fact_age',
  maritalStatus: 'fact_maritalStatus',
  children: 'fact_children',
  landAcres: 'fact_landAcres',
  monthlyIncome: 'fact_monthlyIncome',
  rationCard: 'fact_rationCard',
  occupation: 'fact_occupation',
};

export const OUTCOME_KEYS: Readonly<Record<SchemeOutcome, PhraseKey>> = {
  QUALIFIES: 'outcome_qualifies',
  MAY_QUALIFY: 'outcome_may',
  DOES_NOT_QUALIFY: 'outcome_not',
};
