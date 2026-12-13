/**
 * @name confirmAnswer.ts
 * @functionality Reads a direct answer for one fact; rejects bare yes/no; self-corrections win; edge cases say what to fix.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §10, docs/decisions.md D37, D42, D52
 */
import type { FactKey, FactValueMap } from '../domain/types';
import { numbersAboutHer } from '../extraction/attribution';
import { isHerAge } from '../extraction/extractor';
import { landAcresFrom } from '../extraction/land';
import type { Lexicon, Token } from '../extraction/lexicon';
import { afterLastCorrection, containsPhrase, coveredBy, tokenize, withoutFillers } from '../extraction/lexicon';
import type { NumberSpan } from '../extraction/numbers';
import { findNumbers } from '../extraction/numbers';
import { matchMaritalStatus, matchRationCard } from '../extraction/ruleBasedExtractor';
import type { KnownChildren } from './childrenAnswer';
import { parseChildren } from './childrenAnswer';

export type { KnownChildren } from './childrenAnswer';

export type ParsedValue = { [K in FactKey]: { kind: 'value'; fact: K; value: FactValueMap[K] } }[FactKey];

/**
 * Why an answer was refused, so the reply can say what to fix: more than one value ("married and
 * widowed"), a daily figure, a birth year, grandchildren, another card, or a number of children
 * without one age per child. No reason means "not understood".
 */
export type InvalidReason = 'ambiguous' | 'notMonthly' | 'birthYear' | 'grandchildren' | 'notRationCard' | 'leasedLand';

export type Invalid = { kind: 'invalid'; reason?: InvalidReason } | { kind: 'invalid'; reason: 'needAges'; count: number; ages: readonly number[] };

export type ParseResult = ParsedValue | { kind: 'skip' } | Invalid;

const INVALID = { kind: 'invalid' } as const;
const AMBIGUOUS = { kind: 'invalid', reason: 'ambiguous' } as const;
const BIRTH_YEARS = { from: 1900, to: 2100 } as const;
/** Below this a monthly income is a misheard or cut-off number ("8" of "8 thousand"), asked again (D81, owner may change). */
export const MIN_PLAUSIBLE_MONTHLY_INCOME = 100;
const THOUSAND = 1000;
const SIXTY = 60;
/** A child this close to her mother's age is a mishearing, asked again; an assumption, never an eligibility rule (D86). */
export const MIN_MOTHER_CHILD_GAP = 12;

/** True when a child's age is too close to hers to be right ("child 50, mother 60"). Nothing is checked without her age. */
export function childTooOld(ages: readonly number[], herAge: number | null): boolean {
  return herAge !== null && ages.some((age) => age >= herAge - MIN_MOTHER_CHILD_GAP);
}

/** The same ages in any order: her repeat of an answer that was asked again (D86). */
export function sameAges(ages: readonly number[], earlier: readonly number[] | null): boolean {
  if (earlier === null || earlier.length !== ages.length) return false;
  const sorted = (list: readonly number[]): string => [...list].sort((a, b) => a - b).join(',');
  return sorted(ages) === sorted(earlier);
}

function distinct(values: readonly number[]): number[] {
  return [...new Set(values)];
}

/** A reply made only of yes / no / ok words, in any language: never a value (AGENTS.md rule 4). */
export function isBareReply(tokens: readonly Token[], lexicon: Lexicon): boolean {
  return coveredBy(tokens, [...lexicon.groups.yes, ...lexicon.groups.no, ...lexicon.groups.ack]);
}

/** The whole answer is "saath" or "saath saal": sixty. Any other word with it keeps it as "with" (D85). */
function isBareSixty(tokens: readonly Token[], lexicon: Lexicon): boolean {
  const words = tokens.filter((t) => t.kind !== 'break');
  return lexicon.groups.bareSixty.some((phrase) => phrase.length === words.length && phrase.every((w, i) => words[i]?.text === w));
}

function parseAge(tokens: readonly Token[], spans: readonly NumberSpan[], lexicon: Lexicon): ParseResult {
  if (spans.length === 0 && isBareSixty(tokens, lexicon)) return { kind: 'value', fact: 'age', value: SIXTY };
  const looksLikeYear = spans.some((n) => n.value >= BIRTH_YEARS.from && n.value <= BIRTH_YEARS.to);
  // The year she was born would need today's date to become an age; the domain has no clock (D52).
  if (looksLikeYear || (containsPhrase(tokens, lexicon.groups.bornIn) && spans.length > 0)) return { kind: 'invalid', reason: 'birthYear' };
  const unique = distinct(numbersAboutHer(tokens, spans, lexicon).map((n) => n.value));
  const age = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (age === undefined || !isHerAge(age)) return INVALID;
  return { kind: 'value', fact: 'age', value: age };
}

function parseLand(tokens: readonly Token[], spans: readonly NumberSpan[], lexicon: Lexicon): ParseResult {
  // Land on lease is not land she owns; she is asked for her own land only, never a guessed split (D52).
  if (containsPhrase(tokens, lexicon.groups.leasedLand)) return { kind: 'invalid', reason: 'leasedLand' };
  if (spans.length === 0 && (containsPhrase(tokens, lexicon.groups.noLand) || containsPhrase(tokens, lexicon.groups.none))) {
    return { kind: 'value', fact: 'landAcres', value: 0 };
  }
  const withUnits = landAcresFrom(tokens, spans, lexicon);
  if (withUnits !== null && containsPhrase(tokens, lexicon.groups.guntaUnits)) return { kind: 'value', fact: 'landAcres', value: withUnits };
  const unique = distinct(spans.map((n) => n.value));
  const acres = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (acres === undefined || acres < 0) return INVALID;
  return { kind: 'value', fact: 'landAcres', value: acres };
}

/** A daily or yearly figure is never converted (that would be an invented rule); she is asked for the month. */
/** "thousands" or "lakhs" with no number straight before it: part of the amount was lost or misheard (D106). */
function hasBarePluralMagnitude(tokens: readonly Token[], lexicon: Lexicon): boolean {
  const plurals = new Set(lexicon.groups.pluralMultipliers.flatMap((p) => (p.length === 1 && p[0] !== undefined ? [p[0]] : [])));
  return tokens.some((token, i) => {
    if (token.kind !== 'word' || !plurals.has(token.text)) return false;
    const before = tokens[i - 1];
    return !(before?.kind === 'number' || (before?.kind === 'word' && lexicon.numbers.units.has(before.text)));
  });
}

function parseIncome(tokens: readonly Token[], numbers: readonly number[], lexicon: Lexicon, heardIncome: number | null): ParseResult {
  if (hasBarePluralMagnitude(tokens, lexicon)) return INVALID;
  if (numbers.length === 0 && containsPhrase(tokens, lexicon.groups.noIncome)) return { kind: 'value', fact: 'monthlyIncome', value: 0 };
  if (numbers.length > 0 && containsPhrase(tokens, lexicon.groups.notMonthly)) return { kind: 'invalid', reason: 'notMonthly' };
  const unique = distinct(numbers);
  const amount = unique[0];
  if (unique.length > 1) return AMBIGUOUS;
  if (amount === undefined || !Number.isInteger(amount) || amount < 0) return INVALID;
  // 0 is a real answer (D42); 1-99, or a thousandth of what she said before, is a number cut short (D81).
  if (amount > 0 && amount < MIN_PLAUSIBLE_MONTHLY_INCOME) return INVALID;
  if (heardIncome !== null && amount * THOUSAND === heardIncome) return INVALID;
  return { kind: 'value', fact: 'monthlyIncome', value: amount };
}

function parseRationCard(tokens: readonly Token[], lexicon: Lexicon): ParseResult {
  // "I have an Aarogyasri card" is a different card, not a yes to the ration card (D52).
  if (containsPhrase(tokens, lexicon.groups.notRationCard) && !containsPhrase(tokens, lexicon.factNames.rationCard)) return { kind: 'invalid', reason: 'notRationCard' };
  const [has, ...rest] = matchRationCard(tokens, lexicon);
  if (has === undefined) return INVALID;
  return rest.length === 0 ? { kind: 'value', fact: 'rationCard', value: has } : AMBIGUOUS;
}

/** Thousand, lakh, crore and their forms: only an income is that large, so elsewhere the answer was misheard (D82). */
function hasMagnitudeWord(tokens: readonly Token[], lexicon: Lexicon): boolean {
  return tokens.some((t) => t.kind === 'word' && (lexicon.numbers.multipliers.get(t.text) ?? 0) >= THOUSAND);
}

function parseTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, known: KnownChildren | null, heardIncome: number | null): ParseResult {
  if (isBareReply(tokens, lexicon)) return INVALID;
  if (fact !== 'monthlyIncome' && hasMagnitudeWord(tokens, lexicon)) return INVALID;
  const spans = findNumbers(tokens, lexicon.numbers);

  switch (fact) {
    case 'age':
      return parseAge(tokens, spans, lexicon);
    case 'maritalStatus': {
      // Only the words she used decide; an unknown word is never matched to the nearest status (D52).
      const [status, ...rest] = matchMaritalStatus(tokens, lexicon);
      if (status === undefined) return INVALID;
      return rest.length === 0 ? { kind: 'value', fact, value: status } : AMBIGUOUS;
    }
    case 'children':
      return parseChildren(tokens, spans, lexicon, known);
    case 'landAcres':
      return parseLand(tokens, spans, lexicon);
    case 'monthlyIncome':
      return parseIncome(tokens, spans.map((n) => n.value), lexicon, heardIncome);
    case 'rationCard':
      return parseRationCard(tokens, lexicon);
    case 'occupation':
      return INVALID;
  }
}

/** Reads a fact's value from already-cleaned tokens, preferring what she said after a self-correction. */
export function parseValueTokens(fact: FactKey, tokens: readonly Token[], lexicon: Lexicon, known: KnownChildren | null = null, heardIncome: number | null = null): ParseResult {
  const tail = afterLastCorrection(tokens, lexicon);
  if (tail !== null) {
    const corrected = parseTokens(fact, tail, lexicon, known, heardIncome);
    if (corrected.kind === 'value') return corrected;
  }
  return parseTokens(fact, tokens, lexicon, known, heardIncome);
}

/**
 * Reads a direct answer for one deciding fact. A fact is confirmed only by its value,
 * so a bare yes/no/ok is never accepted (AGENTS.md rule 4). Filler sounds are ignored and a
 * self-correction wins ("35, actually 40" is 40).
 */
export function parseAnswer(fact: FactKey, text: string, lexicon: Lexicon, known: KnownChildren | null = null, heardIncome: number | null = null): ParseResult {
  const tokens = withoutFillers(tokenize(text), lexicon);
  if (containsPhrase(tokens, lexicon.groups.dontKnow)) return { kind: 'skip' };
  return parseValueTokens(fact, tokens, lexicon, known, heardIncome);
}
