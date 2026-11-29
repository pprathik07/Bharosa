/**
 * @name facts.test.ts
 * @functionality Derived facts: heard counts as missing; child-age edge cases.
 * @layer tests
 * @see docs/rules-engine.md
 */
import { describe, expect, it } from 'vitest';
import { deriveFact, emptyFacts } from '../../src/domain/facts';
import { confirmedFacts, heardFacts } from '../fixtures/facts';

describe('deriveFact', () => {
  it('is missing for every fact of an empty session', () => {
    const facts = emptyFacts();
    for (const key of ['age', 'maritalStatus', 'landAcres', 'monthlyIncome', 'rationCard', 'hasChildUnder18'] as const) {
      expect(deriveFact(facts, key)).toEqual({ state: 'missing' });
    }
  });

  it('treats a heard fact as missing', () => {
    expect(deriveFact(heardFacts({ age: 35 }), 'age')).toEqual({ state: 'missing' });
    expect(deriveFact(heardFacts({ children: { count: 1, ages: [4] } }), 'hasChildUnder18')).toEqual({ state: 'missing' });
  });

  it('returns confirmed values', () => {
    expect(deriveFact(confirmedFacts({ age: 35 }), 'age')).toEqual({ state: 'known', value: 35 });
    expect(deriveFact(confirmedFacts({ rationCard: false }), 'rationCard')).toEqual({ state: 'known', value: false });
  });

  describe('hasChildUnder18', () => {
    it('is missing while ages are incomplete', () => {
      expect(deriveFact(confirmedFacts({ children: { count: 2, ages: [10] } }), 'hasChildUnder18')).toEqual({ state: 'missing' });
    });
    it('is false with no children', () => {
      expect(deriveFact(confirmedFacts({ children: { count: 0, ages: [] } }), 'hasChildUnder18')).toEqual({ state: 'known', value: false });
    });
    it('is false when every child is 18 or older', () => {
      expect(deriveFact(confirmedFacts({ children: { count: 2, ages: [18, 20] } }), 'hasChildUnder18')).toEqual({ state: 'known', value: false });
    });
    it('is true when any child is under 18', () => {
      expect(deriveFact(confirmedFacts({ children: { count: 3, ages: [20, 17, 19] } }), 'hasChildUnder18')).toEqual({ state: 'known', value: true });
    });
  });
});
