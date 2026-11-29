/**
 * @name facts.ts
 * @functionality Test helpers: build heard/confirmed facts, FACTS_A, deepFreeze.
 * @layer tests (fixture)
 * @see docs/testing.md §2
 */
import { emptyFacts, withFact } from '../../src/domain/facts';
import type { ExtractedFacts, FactSource, Facts } from '../../src/domain/types';

export const FACTS_A_VALUES = {
  age: 35,
  maritalStatus: 'widowed',
  children: { count: 2, ages: [10, 7] },
  monthlyIncome: 6000,
  rationCard: true,
} as const satisfies ExtractedFacts;

type Status = 'heard' | 'confirmed';

function fact<T>(value: T, status: Status): { status: Status; value: T; source: FactSource } {
  return { status, value, source: status === 'confirmed' ? 'direct_answer' : 'speech' };
}

function build(v: ExtractedFacts, status: Status): Facts {
  let facts = emptyFacts();
  if (v.age !== undefined) facts = withFact(facts, 'age', fact(v.age, status));
  if (v.maritalStatus !== undefined) facts = withFact(facts, 'maritalStatus', fact(v.maritalStatus, status));
  if (v.children !== undefined) facts = withFact(facts, 'children', fact(v.children, status));
  if (v.landAcres !== undefined) facts = withFact(facts, 'landAcres', fact(v.landAcres, status));
  if (v.monthlyIncome !== undefined) facts = withFact(facts, 'monthlyIncome', fact(v.monthlyIncome, status));
  if (v.rationCard !== undefined) facts = withFact(facts, 'rationCard', fact(v.rationCard, status));
  if (v.occupation !== undefined) facts = withFact(facts, 'occupation', fact(v.occupation, status));
  return facts;
}

export function confirmedFacts(values: ExtractedFacts): Facts {
  return build(values, 'confirmed');
}

export function heardFacts(values: ExtractedFacts): Facts {
  return build(values, 'heard');
}

export function factsA(overrides: ExtractedFacts = {}): Facts {
  return confirmedFacts({
    ...FACTS_A_VALUES,
    children: { count: 2, ages: [10, 7] },
    ...overrides,
  });
}

export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) deepFreeze<unknown>(child);
    Object.freeze(value);
  }
  return value;
}
