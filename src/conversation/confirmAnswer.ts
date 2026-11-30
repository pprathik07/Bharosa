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
export type Invalid =
  | { kind: 'invalid'; reason?: 'ambiguous' | 'notMonthly' }
  | { kind: 'invalid'; reason: 'needAges'; count: number; ages: readonly number[] };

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
/** What the call already knows about her children before this answer. */
export interface KnownChildren {
  count: number;
  /** Ages she has already given, when she answers them a few at a time. */
  ages: readonly number[];
  /** True right after Bharosa asked "how old is each one?": then a bare number is an age, never a count. */
  askedForAges: boolean;
}

function parseChildren(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon, known: KnownChildren | null): ParseResult {
  if (containsPhrase(tokens, lexicon.groups.none)) return { kind: 'value', fact: 'children', value: { count: 0, ages: [] } };
  const [count, ...ages] = numbers;
  const complete = count !== undefined && ages.length === count && count > 0;
  // A bare count is ambiguous on its own; after the ages question (or with two or more children heard) bare numbers are the ages.
  if (known !== null && known.count > 0 && !complete && numbers.length > 0 && numbers.every(isChildAge) && (known.askedForAges || (known.count > 1 && numbers.length >= 2))) {
    // "I have two children" said again while the ages are asked is the count repeated, not an age of 2.
    const restatedCount = numbers.length === 1 && count === known.count && containsPhrase(tokens, lexicon.groups.children);
    if (restatedCount) return { kind: 'invalid', reason: 'needAges', count: known.count, ages: known.askedForAges ? known.ages : [] };
    const given = [...(known.askedForAges ? known.ages : []), ...numbers];
    if (given.length === known.count) return { kind: 'value', fact: 'children', value: { count: known.count, ages: given } };
    if (given.length < known.count) return { kind: 'invalid', reason: 'needAges', count: known.count, ages: given };
  }
  // "a son aged 8": one child named in words, one number, which is the age.
  const [only] = numbers;
  if (numbers.length === 1 && only !== undefined && containsPhrase(tokens, lexicon.groups.oneChild)) {
    return isChildAge(only) ? { kind: 'value', fact: 'children', value: { count: 1, ages: [only] } } : INVALID;
  }
  if (numbers.length === 0 && containsPhrase(tokens, lexicon.groups.oneChild)) return { kind: 'invalid', reason: 'needAges', count: 1, ages: [] };
  if (count === undefined || !Number.isInteger(count) || count < 0 || count > MAX_CHILDREN) return INVALID;
  if (!ages.every(isChildAge) || ages.length > count) return INVALID;
  if (ages.length < count) return { kind: 'invalid', reason: 'needAges', count, ages };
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

/** A daily or yearly figure is never converted (that would be an invented rule); she is asked for the month. */
function parseIncome(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon): ParseResult {
  if (numbers.length === 0 && containsPhrase(tokens, lexicon.groups.noIncome)) return { kind: 'value', fact: 'monthlyIncome', value: 0 };
  if (numbers.length > 0 && containsPhrase(tokens, lexicon.groups.notMonthly)) return { kind: 'invalid', reason: 'notMonthly' };
  const unique = distinct(numbers);
  const amount = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (amount === undefined || !Number.isInteger(amount) || amount < 0) return INVALID;
  return { kind: 'value', fact: 'monthlyIncome', value: amount };
}

function parseTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, known: KnownChildren | null): ParseResult {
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
      return parseChildren(tokens, numbers, lexicon, known);
    case 'landAcres':
      return parseLand(tokens, numbers, lexicon);
    case 'monthlyIncome':
      return parseIncome(tokens, numbers, lexicon);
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
export function parseValueTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, known: KnownChildren | null = null): ParseResult {
  const tail = afterLastCorrection(tokens, lexicon);
  if (tail !== null) {
    const corrected = parseTokens(fact, tail, lexicon, known);
    if (corrected.kind === 'value') return corrected;
  }
  return parseTokens(fact, tokens, lexicon, known);
}

/**
 * Reads a direct answer for one deciding fact. A fact is confirmed only by its value,
 * so a bare yes/no/ok is never accepted (AGENTS.md rule 4). Filler sounds are ignored and a
 * self-correction wins ("35, actually 40" is 40).
 */
export function parseAnswer(fact: FactKey, text: string, lexicon: Lexicon, known: KnownChildren | null = null): ParseResult {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (containsPhrase(tokens, lexicon.groups.dontKnow)) return { kind: 'skip' };
  return parseValueTokens(fact, tokens, lexicon, known);
}
