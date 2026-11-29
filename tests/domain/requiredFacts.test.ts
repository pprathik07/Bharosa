/**
 * @name requiredFacts.test.ts
 * @functionality Only deciding facts are asked; land is asked once a rule uses it.
 * @layer tests
 * @see D5
 */
import { describe, expect, it } from 'vitest';
import { requiredFacts } from '../../src/domain/requiredFacts';
import { loadSchemes } from '../../src/domain/schemes';
import schemeJson from '../../data/schemes/telangana.json';

describe('requiredFacts', () => {
  const schemes = loadSchemes(schemeJson, 'telangana.json').schemes;

  it('asks exactly the deciding facts of the SAMPLE schemes, in the confirmation order', () => {
    expect(requiredFacts(schemes)).toEqual(['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard']);
  });

  it('asks land only while some rule uses it (D5)', () => {
    const withoutLandRules = schemes.filter((s) => !s.rules.some((r) => r.condition.fact === 'landAcres'));
    expect(requiredFacts(withoutLandRules)).toEqual(['age', 'maritalStatus', 'children', 'monthlyIncome', 'rationCard']);
  });

  it('asks land automatically once a rule uses it', () => {
    const [first, ...rest] = schemes;
    if (first === undefined) throw new Error('no schemes');
    const withLand = {
      ...first,
      rules: [
        ...first.rules,
        {
          id: 'R9',
          description: { en: 'Less than 2 acres' },
          condition: { fact: 'landAcres' as const, op: 'lt' as const, value: 2 },
          status: 'SAMPLE' as const,
          sourceUrl: 'SOURCE-URL-PLACEHOLDER',
          lastVerifiedAt: null,
        },
      ],
    };
    expect(requiredFacts([withLand, ...rest])).toEqual(['age', 'maritalStatus', 'children', 'landAcres', 'monthlyIncome', 'rationCard']);
  });

  it('is empty with no schemes', () => {
    expect(requiredFacts([])).toEqual([]);
  });
});
