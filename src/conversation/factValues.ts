/**
 * @name factValues.ts
 * @functionality Typed fact entries: store heard/confirmed, display text, and what counts as a correction.
 * @layer conversation (pure)
 * @see D31, D33
 */
import { confirmedFact, heardFact, withFact } from '../domain/facts';
import type { PhraseFn } from '../domain/outputs';
import type { ExtractedFacts, FactKey, Facts, FactSource, FactValueMap, Lang } from '../domain/types';

const INDIAN_GROUPING = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export type FactEntry = { [K in FactKey]: { fact: K; value: FactValueMap[K] } }[FactKey];

export function heardEntry(heard: ExtractedFacts, key: FactKey): FactEntry | null {
  switch (key) {
    case 'age':
      return heard.age === undefined ? null : { fact: key, value: heard.age };
    case 'maritalStatus':
      return heard.maritalStatus === undefined ? null : { fact: key, value: heard.maritalStatus };
    case 'children':
      return heard.children === undefined ? null : { fact: key, value: heard.children };
    case 'landAcres':
      return heard.landAcres === undefined ? null : { fact: key, value: heard.landAcres };
    case 'monthlyIncome':
      return heard.monthlyIncome === undefined ? null : { fact: key, value: heard.monthlyIncome };
    case 'rationCard':
      return heard.rationCard === undefined ? null : { fact: key, value: heard.rationCard };
    case 'occupation':
      return heard.occupation === undefined ? null : { fact: key, value: heard.occupation };
  }
}

export function confirmedEntry(facts: Facts, key: FactKey): FactEntry | null {
  switch (key) {
    case 'age':
      return facts.age.status === 'confirmed' ? { fact: key, value: facts.age.value } : null;
    case 'maritalStatus':
      return facts.maritalStatus.status === 'confirmed' ? { fact: key, value: facts.maritalStatus.value } : null;
    case 'children':
      return facts.children.status === 'confirmed' ? { fact: key, value: facts.children.value } : null;
    case 'landAcres':
      return facts.landAcres.status === 'confirmed' ? { fact: key, value: facts.landAcres.value } : null;
    case 'monthlyIncome':
      return facts.monthlyIncome.status === 'confirmed' ? { fact: key, value: facts.monthlyIncome.value } : null;
    case 'rationCard':
      return facts.rationCard.status === 'confirmed' ? { fact: key, value: facts.rationCard.value } : null;
    case 'occupation':
      return facts.occupation.status === 'confirmed' ? { fact: key, value: facts.occupation.value } : null;
  }
}

export function storeConfirmed(facts: Facts, entry: FactEntry): Facts {
  switch (entry.fact) {
    case 'age':
      return withFact(facts, entry.fact, confirmedFact<'age'>(entry.value));
    case 'maritalStatus':
      return withFact(facts, entry.fact, confirmedFact<'maritalStatus'>(entry.value));
    case 'children':
      return withFact(facts, entry.fact, confirmedFact<'children'>(entry.value));
    case 'landAcres':
      return withFact(facts, entry.fact, confirmedFact<'landAcres'>(entry.value));
    case 'monthlyIncome':
      return withFact(facts, entry.fact, confirmedFact<'monthlyIncome'>(entry.value));
    case 'rationCard':
      return withFact(facts, entry.fact, confirmedFact<'rationCard'>(entry.value));
    case 'occupation':
      return withFact(facts, entry.fact, confirmedFact<'occupation'>(entry.value));
  }
}

/** Extraction can only ever produce 'heard' facts; confirmation needs a direct answer. */
export function storeHeard(facts: Facts, entry: FactEntry, source: FactSource): Facts {
  switch (entry.fact) {
    case 'age':
      return withFact(facts, entry.fact, heardFact<'age'>(entry.value, source));
    case 'maritalStatus':
      return withFact(facts, entry.fact, heardFact<'maritalStatus'>(entry.value, source));
    case 'children':
      return withFact(facts, entry.fact, heardFact<'children'>(entry.value, source));
    case 'landAcres':
      return withFact(facts, entry.fact, heardFact<'landAcres'>(entry.value, source));
    case 'monthlyIncome':
      return withFact(facts, entry.fact, heardFact<'monthlyIncome'>(entry.value, source));
    case 'rationCard':
      return withFact(facts, entry.fact, heardFact<'rationCard'>(entry.value, source));
    case 'occupation':
      return withFact(facts, entry.fact, heardFact<'occupation'>(entry.value, source));
  }
}

/**
 * True when the direct answer disagrees with what free speech produced. Filling in something speech
 * left out (children's ages after "two children") is not a correction, so it is not flagged.
 */
export function contradicts(heard: FactEntry, confirmed: FactEntry): boolean {
  if (heard.fact === 'children' && confirmed.fact === 'children') {
    const agesKnown = heard.value.ages.length > 0;
    return heard.value.count !== confirmed.value.count || (agesKnown && JSON.stringify(heard.value.ages) !== JSON.stringify(confirmed.value.ages));
  }
  return heard.fact !== confirmed.fact || JSON.stringify(heard.value) !== JSON.stringify(confirmed.value);
}

export function displayValue(entry: FactEntry, lang: Lang, phrase: PhraseFn): string {
  switch (entry.fact) {
    case 'age':
      return String(entry.value);
    case 'landAcres':
      return phrase(entry.value === 1 ? 'value_land_one' : 'value_land', lang, { acres: entry.value }).text;
    case 'monthlyIncome':
      // Digits with Indian grouping (6,000; 1,50,000): numbers are always shown as digits (D20).
      return phrase('value_income', lang, { amount: INDIAN_GROUPING.format(entry.value) }).text;
    case 'maritalStatus':
      return phrase(`value_${entry.value}`, lang).text;
    case 'rationCard':
      return phrase(entry.value ? 'value_has_card' : 'value_no_card', lang).text;
    case 'children': {
      const { count, ages } = entry.value;
      return count > 0 && ages.length === count
        ? phrase(count === 1 ? 'value_children_one' : 'value_children', lang, { count, ages: ages.join(', ') }).text
        : phrase('value_children_count', lang, { count }).text;
    }
    case 'occupation':
      // The label is never shown or logged; only the fact that work was mentioned.
      return phrase('value_mentioned', lang).text;
  }
}
