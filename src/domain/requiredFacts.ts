/**
 * @name requiredFacts.ts
 * @functionality Confirmation order and which facts the active scheme rules need asked.
 * @layer domain (pure)
 * @see docs/rules-engine.md
 */
import type { DerivedFactKey, FactKey, Scheme } from './types';

export const CONFIRMATION_ORDER: readonly FactKey[] = [
  'age',
  'maritalStatus',
  'children',
  'landAcres',
  'monthlyIncome',
  'rationCard',
];

export const DERIVED_SOURCE: { readonly [K in DerivedFactKey]: FactKey } = {
  age: 'age',
  maritalStatus: 'maritalStatus',
  landAcres: 'landAcres',
  monthlyIncome: 'monthlyIncome',
  rationCard: 'rationCard',
  hasChildUnder18: 'children',
};

export function confirmationRank(fact: FactKey): number {
  const index = CONFIRMATION_ORDER.indexOf(fact);
  return index === -1 ? CONFIRMATION_ORDER.length : index;
}

export function sortByConfirmationOrder<T>(items: readonly T[], factOf: (item: T) => FactKey): T[] {
  return [...items].sort((a, b) => confirmationRank(factOf(a)) - confirmationRank(factOf(b)));
}

export function requiredFacts(schemes: readonly Scheme[]): FactKey[] {
  const used = new Set<FactKey>();
  for (const scheme of schemes) {
    for (const rule of scheme.rules) used.add(DERIVED_SOURCE[rule.condition.fact]);
  }
  return CONFIRMATION_ORDER.filter((fact) => used.has(fact));
}
