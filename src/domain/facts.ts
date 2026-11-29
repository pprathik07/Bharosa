/**
 * @name facts.ts
 * @functionality Empty facts, heard/confirmed setters, and deriveFact (only confirmed facts count; hasChildUnder18 needs all ages).
 * @layer domain (pure)
 * @see docs/rules-engine.md
 */
import type { DerivedFact, DerivedFactKey, Fact, FactKey, FactSource, Facts, FactValueMap } from './types';

function missing<K extends FactKey>(): Fact<K> {
  return { status: 'missing', value: null, source: null };
}

export function emptyFacts(): Facts {
  return {
    age: missing(),
    maritalStatus: missing(),
    children: missing(),
    landAcres: missing(),
    monthlyIncome: missing(),
    rationCard: missing(),
    occupation: missing(),
  };
}

export function withFact<K extends FactKey>(facts: Facts, key: K, fact: Fact<K>): Facts {
  return { ...facts, [key]: fact };
}

export function heardFact<K extends FactKey>(value: FactValueMap[K], source: FactSource): Fact<K> {
  return { status: 'heard', value, source };
}

export function confirmedFact<K extends FactKey>(value: FactValueMap[K]): Fact<K> {
  return { status: 'confirmed', value, source: 'direct_answer' };
}

function confirmedValue<K extends FactKey>(fact: Fact<K>): { state: 'known'; value: FactValueMap[K] } | { state: 'missing' } {
  return fact.status === 'confirmed' ? { state: 'known', value: fact.value } : { state: 'missing' };
}

const DERIVERS: { [K in DerivedFactKey]: (facts: Facts) => DerivedFact<K> } = {
  age: (facts) => confirmedValue(facts.age),
  maritalStatus: (facts) => confirmedValue(facts.maritalStatus),
  landAcres: (facts) => confirmedValue(facts.landAcres),
  monthlyIncome: (facts) => confirmedValue(facts.monthlyIncome),
  rationCard: (facts) => confirmedValue(facts.rationCard),
  hasChildUnder18: (facts) => {
    const children = facts.children;
    // Without every age the rule cannot be decided either way, so it stays unknown.
    if (children.status !== 'confirmed' || children.value.ages.length !== children.value.count) {
      return { state: 'missing' };
    }
    return { state: 'known', value: children.value.ages.some((age) => age < 18) };
  },
};

export function deriveFact<K extends DerivedFactKey>(facts: Facts, key: K): DerivedFact<K> {
  return DERIVERS[key](facts);
}
