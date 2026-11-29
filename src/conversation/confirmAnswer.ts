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

export type ParseResult = ParsedValue | { kind: 'skip' } | { kind: 'invalid' };

const INVALID = { kind: 'invalid' } as const;

function distinct(values: readonly number[]): number[] {
  return [...new Set(values)];
}

function isBareReply(tokens: readonly Token[], lexicon: Lexicon): boolean {
  return coveredBy(tokens, [...lexicon.groups.yes, ...lexicon.groups.no, ...lexicon.groups.ack]);
}

function parseAge(numbers: readonly number[]): ParseResult {
  const unique = distinct(numbers);
  const age = unique[0];
  if (unique.length !== 1 || age === undefined || !Number.isInteger(age) || age < 0 || age > 120) return INVALID;
  return { kind: 'value', fact: 'age', value: age };
}

function parseChildren(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon): ParseResult {
  if (containsPhrase(tokens, lexicon.groups.none)) return { kind: 'value', fact: 'children', value: { count: 0, ages: [] } };
  const [count, ...ages] = numbers;
  if (count === undefined || !Number.isInteger(count) || count < 0 || count > MAX_CHILDREN) return INVALID;
  if (ages.length !== count) return INVALID;
  if (!ages.every((age) => Number.isInteger(age) && age >= 0 && age <= MAX_CHILD_AGE)) return INVALID;
  return { kind: 'value', fact: 'children', value: { count, ages } };
}

function parseLand(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon): ParseResult {
  if (numbers.length === 0 && (containsPhrase(tokens, lexicon.groups.noLand) || containsPhrase(tokens, lexicon.groups.none))) {
    return { kind: 'value', fact: 'landAcres', value: 0 };
  }
  const unique = distinct(numbers);
  const acres = unique[0];
  if (unique.length !== 1 || acres === undefined || acres < 0) return INVALID;
  return { kind: 'value', fact: 'landAcres', value: acres };
}

function parseIncome(numbers: readonly number[]): ParseResult {
  const unique = distinct(numbers);
  const amount = unique[0];
  if (unique.length !== 1 || amount === undefined || !Number.isInteger(amount) || amount < 0) return INVALID;
  return { kind: 'value', fact: 'monthlyIncome', value: amount };
}

function parseTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon): ParseResult {
  if (isBareReply(tokens, lexicon)) return INVALID;
  const numbers = findNumbers(tokens, lexicon.numbers).map((n) => n.value);

  switch (fact) {
    case 'age':
      return parseAge(numbers);
    case 'maritalStatus': {
      const [status, ...rest] = matchMaritalStatus(tokens, lexicon);
      return status !== undefined && rest.length === 0 ? { kind: 'value', fact, value: status } : INVALID;
    }
    case 'children':
      return parseChildren(tokens, numbers, lexicon);
    case 'landAcres':
      return parseLand(tokens, numbers, lexicon);
    case 'monthlyIncome':
      return parseIncome(numbers);
    case 'rationCard': {
      const [has, ...rest] = matchRationCard(tokens, lexicon);
      return has !== undefined && rest.length === 0 ? { kind: 'value', fact, value: has } : INVALID;
    }
    case 'occupation':
      return INVALID;
  }
}

/** Reads a fact's value from already-cleaned tokens, preferring what she said after a self-correction. */
export function parseValueTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon): ParseResult {
  const tail = afterLastCorrection(tokens, lexicon);
  if (tail !== null) {
    const corrected = parseTokens(fact, tail, lexicon);
    if (corrected.kind === 'value') return corrected;
  }
  return parseTokens(fact, tokens, lexicon);
}

/**
 * Reads a direct answer for one deciding fact. A fact is confirmed only by its value,
 * so a bare yes/no/ok is never accepted (AGENTS.md rule 4). Filler sounds are ignored and a
 * self-correction wins ("35, actually 40" is 40).
 */
export function parseAnswer(fact: FactKey, text: string, lexicon: Lexicon): ParseResult {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (containsPhrase(tokens, lexicon.groups.dontKnow)) return { kind: 'skip' };
  return parseValueTokens(fact, tokens, lexicon);
}
