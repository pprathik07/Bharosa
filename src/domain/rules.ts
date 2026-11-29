/**
 * @name rules.ts
 * @functionality The rules engine: compare, evaluateRule, evaluateScheme (fail > unknown > pass), evaluateAll.
 * @layer domain (pure)
 * @see docs/rules-engine.md
 */
import { deriveFact } from './facts';
import { DERIVED_SOURCE, sortByConfirmationOrder } from './requiredFacts';
import type { Condition, DerivedFactKey, Facts, Op, Rule, RuleOutcome, RuleResult, Scheme, SchemeOutcome, SchemeResult } from './types';

export class RuleTypeError extends Error {
  constructor(op: Op) {
    super(`Rule op '${op}' needs two numbers`);
    this.name = 'RuleTypeError';
  }
}

type Comparable = number | string | boolean;

export function compare(left: Comparable, op: Op, right: Comparable): boolean {
  switch (op) {
    case 'eq':
      return left === right;
    case 'neq':
      return left !== right;
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte':
      // A mismatched type is a data bug; failing loudly beats a silent 'fail'.
      if (typeof left !== 'number' || typeof right !== 'number') throw new RuleTypeError(op);
      if (op === 'gt') return left > right;
      if (op === 'gte') return left >= right;
      if (op === 'lt') return left < right;
      return left <= right;
  }
}

function evaluateCondition(condition: Condition, facts: Facts): RuleOutcome {
  const derived = deriveFact(facts, condition.fact);
  if (derived.state === 'missing') return 'unknown';
  return compare(derived.value, condition.op, condition.value) ? 'pass' : 'fail';
}

export function evaluateRule(rule: Rule, facts: Facts): RuleOutcome {
  return evaluateCondition(rule.condition, facts);
}

function decideOutcome(ruleResults: readonly RuleResult[]): SchemeOutcome {
  if (ruleResults.some((r) => r.outcome === 'fail')) return 'DOES_NOT_QUALIFY';
  if (ruleResults.some((r) => r.outcome === 'unknown')) return 'MAY_QUALIFY';
  return 'QUALIFIES';
}

function missingDerivedFacts(scheme: Scheme, ruleResults: readonly RuleResult[]): DerivedFactKey[] {
  const unknown = scheme.rules.filter((_, i) => ruleResults[i]?.outcome === 'unknown').map((r) => r.condition.fact);
  const unique = [...new Set(unknown)];
  return sortByConfirmationOrder(unique, (key) => DERIVED_SOURCE[key]);
}

export function evaluateScheme(scheme: Scheme, facts: Facts): SchemeResult {
  const ruleResults: RuleResult[] = scheme.rules.map((rule) => ({ ruleId: rule.id, outcome: evaluateRule(rule, facts) }));
  const outcome = decideOutcome(ruleResults);
  return {
    schemeId: scheme.id,
    outcome,
    ruleResults,
    failedRuleIds: ruleResults.filter((r) => r.outcome === 'fail').map((r) => r.ruleId),
    missingFacts: outcome === 'MAY_QUALIFY' ? missingDerivedFacts(scheme, ruleResults) : [],
  };
}

export function evaluateAll(schemes: readonly Scheme[], facts: Facts): SchemeResult[] {
  return schemes.map((scheme) => evaluateScheme(scheme, facts));
}
