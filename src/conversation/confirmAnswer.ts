/**
 * @name confirmAnswer.ts
 * @functionality Reads a direct answer for one fact; rejects bare yes/no; self-corrections win.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §10
 */
import type { FactKey, FactValueMap } from '../domain/types';
import { MAX_CHILD_AGE, MAX_CHILDREN } from '../extraction/extractor';
import type { Lexicon, Token } from '../extraction/lexicon';
import { afterLastCorrection, containsPhrase, coveredBy, tokenize, withoutFillers } from '../extraction/lexicon';
import { findNumbers } from '../extraction/numbers';
import { matchMaritalStatus, matchRationCard } from '../extraction/ruleBasedExtractor';

export type ParsedValue = { [K in FactKey]: { kind: 'value'; fact: K; value: FactValueMap[K] } }[FactKey];

/**
 * Why an answer was refused, so the reply can say what to fix: more than one value ("married and
 * widowed"), or a number of children without one age per child. No reason means "not understood".
 */
export type Invalid = { kind: 'invalid'; reason?: 'ambiguous' } | { kind: 'invalid'; reason: 'needAges'; count: number };

export type ParseResult = ParsedValue | { kind: 'skip' } | Invalid;

const INVALID = { kind: 'invalid' } as const;
const AMBIGUOUS = { kind: 'invalid', reason: 'ambiguous' } as const;

function distinct(values: readonly number[]): number[] {
  return [...new Set(values)];
}

/** A reply made only of yes / no / ok words, in any language: never a value (AGENTS.md rule 4). */
export function isBareReply(tokens: readonly Token[], lexicon: Lexicon): boolean {
  return coveredBy(tokens, [...lexicon.groups.yes, ...lexicon.groups.no, ...lexicon.groups.ack]);
}

function parseAge(numbers: readonly number[]): ParseResult {
  const unique = distinct(numbers);
  const age = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (age === undefined || !Number.isInteger(age) || age < 0 || age > 120) return INVALID;
  return { kind: 'value', fact: 'age', value: age };
}

const isChildAge = (age: number): boolean => Number.isInteger(age) && age >= 0 && age <= MAX_CHILD_AGE;

/**
 * "4" or "4 children, 12 and 14" gives a count but not every age; the rules need each age (rules-engine.md),
 * so the reply asks for them. When she already gave the count, a reply of exactly that many ages completes it.
 */
function parseChildren(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon, knownCount: number | null): ParseResult {
  if (containsPhrase(tokens, lexicon.groups.none)) return { kind: 'value', fact: 'children', value: { count: 0, ages: [] } };
  const [count, ...ages] = numbers;
  const agesOnly = knownCount !== null && knownCount > 1 && numbers.length >= 2 && ages.length !== count && numbers.every(isChildAge);
  if (agesOnly && numbers.length === knownCount) return { kind: 'value', fact: 'children', value: { count: knownCount, ages: [...numbers] } };
  if (agesOnly && numbers.length < knownCount) return { kind: 'invalid', reason: 'needAges', count: knownCount };
  if (count === undefined || !Number.isInteger(count) || count < 0 || count > MAX_CHILDREN) return INVALID;
  if (!ages.every(isChildAge) || ages.length > count) return INVALID;
  if (ages.length < count) return { kind: 'invalid', reason: 'needAges', count };
  return { kind: 'value', fact: 'children', value: { count, ages } };
}

function parseLand(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon): ParseResult {
  if (numbers.length === 0 && (containsPhrase(tokens, lexicon.groups.noLand) || containsPhrase(tokens, lexicon.groups.none))) {
    return { kind: 'value', fact: 'landAcres', value: 0 };
  }
  const unique = distinct(numbers);
  const acres = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (acres === undefined || acres < 0) return INVALID;
  return { kind: 'value', fact: 'landAcres', value: acres };
}

function parseIncome(numbers: readonly number[]): ParseResult {
  const unique = distinct(numbers);
  const amount = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (amount === undefined || !Number.isInteger(amount) || amount < 0) return INVALID;
  return { kind: 'value', fact: 'monthlyIncome', value: amount };
}

function parseTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, knownCount: number | null): ParseResult {
  if (isBareReply(tokens, lexicon)) return INVALID;
  const numbers = findNumbers(tokens, lexicon.numbers).map((n) => n.value);

  switch (fact) {
    case 'age':
      return parseAge(numbers);
    case 'maritalStatus': {
      const [status, ...rest] = matchMaritalStatus(tokens, lexicon);
      if (status === undefined) return INVALID;
      return rest.length === 0 ? { kind: 'value', fact, value: status } : AMBIGUOUS;
    }
    case 'children':
      return parseChildren(tokens, numbers, lexicon, knownCount);
    case 'landAcres':
      return parseLand(tokens, numbers, lexicon);
    case 'monthlyIncome':
      return parseIncome(numbers);
    case 'rationCard': {
      const [has, ...rest] = matchRationCard(tokens, lexicon);
      if (has === undefined) return INVALID;
      return rest.length === 0 ? { kind: 'value', fact, value: has } : AMBIGUOUS;
    }
    case 'occupation':
      return INVALID;
  }
}

/** Reads a fact's value from already-cleaned tokens, preferring what she said after a self-correction. */
export function parseValueTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, knownCount: number | null = null): ParseResult {
  const tail = afterLastCorrection(tokens, lexicon);
  if (tail !== null) {
    const corrected = parseTokens(fact, tail, lexicon, knownCount);
    if (corrected.kind === 'value') return corrected;
  }
  return parseTokens(fact, tokens, lexicon, knownCount);
}

/**
 * Reads a direct answer for one deciding fact. A fact is confirmed only by its value,
 * so a bare yes/no/ok is never accepted (AGENTS.md rule 4). Filler sounds are ignored and a
 * self-correction wins ("35, actually 40" is 40).
 */
export function parseAnswer(fact: FactKey, text: string, lexicon: Lexicon, knownChildCount: number | null = null): ParseResult {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (containsPhrase(tokens, lexicon.groups.dontKnow)) return { kind: 'skip' };
  return parseValueTokens(fact, tokens, lexicon, knownChildCount);
}
