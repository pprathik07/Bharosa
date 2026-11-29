/**
 * @name rules.test.ts
 * @functionality Every op at its boundary, precedence, ordering, worked examples, purity.
 * @layer tests
 * @see docs/rules-engine.md
 */
import { describe, expect, it } from 'vitest';
import { compare, evaluateAll, evaluateRule, evaluateScheme, RuleTypeError } from '../../src/domain/rules';
import { loadSchemes } from '../../src/domain/schemes';
import type { Condition, Rule, Scheme } from '../../src/domain/types';
import { SOURCE_URL_PLACEHOLDER } from '../../src/domain/types';
import schemeJson from '../../data/schemes/telangana.json';
import { confirmedFacts, deepFreeze, factsA, heardFacts } from '../fixtures/facts';

const SCHEMES = loadSchemes(schemeJson, 'telangana.json').schemes;

function rule(condition: Condition, id = 'R1'): Rule {
  return { id, description: { en: 'test rule' }, condition, status: 'SAMPLE', sourceUrl: SOURCE_URL_PLACEHOLDER, lastVerifiedAt: null };
}

function scheme(rules: Rule[]): Scheme {
  return {
    id: 'test_scheme',
    name: { en: 'Test' },
    status: 'SAMPLE',
    lastChecked: null,
    sourceUrl: SOURCE_URL_PLACEHOLDER,
    rules,
    documents: { en: [] },
    office: { en: 'OFFICE-PLACEHOLDER' },
  };
}

function byId(id: string) {
  const result = evaluateAll(SCHEMES, factsA()).find((r) => r.schemeId === id);
  if (result === undefined) throw new Error(`no result for ${id}`);
  return result;
}

describe('compare', () => {
  it.each([
    ['eq', 5, 5, true],
    ['eq', 5, 6, false],
    ['neq', 'widowed', 'married', true],
    ['neq', true, true, false],
    ['gt', 6, 5, true],
    ['gt', 5, 5, false],
    ['gte', 5, 5, true],
    ['gte', 4, 5, false],
    ['lt', 4, 5, true],
    ['lt', 5, 5, false],
    ['lte', 5, 5, true],
    ['lte', 6, 5, false],
  ] as const)('%s(%s, %s) is %s', (op, left, right, expected) => {
    expect(compare(left, op, right)).toBe(expected);
  });

  it('does not coerce', () => {
    expect(compare(1, 'eq', true)).toBe(false);
    expect(compare('5', 'eq', 5)).toBe(false);
  });

  it('throws on a numeric op with a non-number', () => {
    expect(() => compare('35', 'gte', 18)).toThrow(RuleTypeError);
    expect(() => compare(true, 'lt', 1)).toThrow(RuleTypeError);
  });
});

describe('evaluateRule boundaries', () => {
  const adult = rule({ fact: 'age', op: 'gte', value: 18 });
  const poor = rule({ fact: 'monthlyIncome', op: 'lt', value: 10000 });

  it('age 18 passes gte 18, 17 fails', () => {
    expect(evaluateRule(adult, confirmedFacts({ age: 18 }))).toBe('pass');
    expect(evaluateRule(adult, confirmedFacts({ age: 17 }))).toBe('fail');
  });

  it('income 9999 passes lt 10000, 10000 fails', () => {
    expect(evaluateRule(poor, confirmedFacts({ monthlyIncome: 9999 }))).toBe('pass');
    expect(evaluateRule(poor, confirmedFacts({ monthlyIncome: 10000 }))).toBe('fail');
  });

  it('a heard fact is unknown', () => {
    expect(evaluateRule(adult, heardFacts({ age: 40 }))).toBe('unknown');
  });
});

describe('evaluateScheme precedence', () => {
  const s = scheme([
    rule({ fact: 'age', op: 'gte', value: 18 }, 'R1'),
    rule({ fact: 'monthlyIncome', op: 'lt', value: 10000 }, 'R2'),
    rule({ fact: 'rationCard', op: 'eq', value: false }, 'R3'),
  ]);

  it('fail + unknown is DOES_NOT_QUALIFY with no missing facts', () => {
    const result = evaluateScheme(s, confirmedFacts({ age: 10 }));
    expect(result.outcome).toBe('DOES_NOT_QUALIFY');
    expect(result.failedRuleIds).toEqual(['R1']);
    expect(result.missingFacts).toEqual([]);
  });

  it('unknown only is MAY_QUALIFY', () => {
    const result = evaluateScheme(s, confirmedFacts({ age: 30 }));
    expect(result.outcome).toBe('MAY_QUALIFY');
    expect(result.missingFacts).toEqual(['monthlyIncome', 'rationCard']);
  });

  it('all pass is QUALIFIES', () => {
    expect(evaluateScheme(s, confirmedFacts({ age: 30, monthlyIncome: 100, rationCard: false })).outcome).toBe('QUALIFIES');
  });

  it('lists failed rules in rule order', () => {
    const result = evaluateScheme(s, confirmedFacts({ age: 10, monthlyIncome: 50000, rationCard: true }));
    expect(result.failedRuleIds).toEqual(['R1', 'R2', 'R3']);
    expect(result.ruleResults.map((r) => r.ruleId)).toEqual(['R1', 'R2', 'R3']);
  });

  it('orders and de-duplicates missing facts by CONFIRMATION_ORDER, not rule order', () => {
    const reversed = scheme([
      rule({ fact: 'rationCard', op: 'eq', value: false }, 'R1'),
      rule({ fact: 'hasChildUnder18', op: 'eq', value: true }, 'R2'),
      rule({ fact: 'monthlyIncome', op: 'lt', value: 9000 }, 'R3'),
      rule({ fact: 'monthlyIncome', op: 'gt', value: 100 }, 'R4'),
      rule({ fact: 'age', op: 'gte', value: 18 }, 'R5'),
    ]);
    expect(evaluateScheme(reversed, confirmedFacts({})).missingFacts).toEqual([
      'age',
      'hasChildUnder18',
      'monthlyIncome',
      'rationCard',
    ]);
  });
});

describe('worked examples from rules-engine.md', () => {
  it('FACTS_A', () => {
    expect(byId('widow_pension').outcome).toBe('QUALIFIES');
    expect(byId('widow_pension').ruleResults.map((r) => r.outcome)).toEqual(['pass', 'pass', 'pass']);
    expect(byId('child_scholarship').outcome).toBe('QUALIFIES');
    expect(byId('ration_card').outcome).toBe('DOES_NOT_QUALIFY');
    expect(byId('ration_card').failedRuleIds).toEqual(['R1']);
  });

  it('FACTS_A without income', () => {
    const facts = confirmedFacts({ age: 35, maritalStatus: 'widowed', children: { count: 2, ages: [10, 7] }, rationCard: true });
    const [widow, child, ration] = evaluateAll(SCHEMES, facts);
    expect(widow).toMatchObject({ outcome: 'MAY_QUALIFY', missingFacts: ['monthlyIncome'] });
    expect(child).toMatchObject({ outcome: 'MAY_QUALIFY', missingFacts: ['monthlyIncome'] });
    expect(ration).toMatchObject({ outcome: 'DOES_NOT_QUALIFY', failedRuleIds: ['R1'], missingFacts: [] });
  });

  it('FACTS_A with income 12000', () => {
    const [widow, child] = evaluateAll(SCHEMES, factsA({ monthlyIncome: 12000 }));
    expect(widow).toMatchObject({ outcome: 'DOES_NOT_QUALIFY', failedRuleIds: ['R3'] });
    expect(child?.outcome).toBe('QUALIFIES');
  });

  it('keeps scheme order', () => {
    expect(evaluateAll(SCHEMES, factsA()).map((r) => r.schemeId)).toEqual(['widow_pension', 'child_scholarship', 'ration_card', 'housing_support', 'skills_training']);
  });
});

describe('purity', () => {
  it('same input gives deep-equal output and the input is not mutated', () => {
    const facts = deepFreeze(factsA());
    const schemes = deepFreeze(structuredClone(SCHEMES));
    const first = evaluateAll(schemes, facts);
    const second = evaluateAll(schemes, facts);
    expect(second).toEqual(first);
    expect(facts).toEqual(factsA());
  });
});
