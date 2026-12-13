/**
 * @name ruleBasedExtractor.ts
 * @functionality Free speech to heard facts using the lexicons; the default extractor that needs no key.
 * @layer extraction (pure)
 * @see D2, D34
 */
import type { ExtractedFacts, Lang, MaritalStatus } from '../domain/types';
import { MARITAL_STATUSES } from '../domain/types';
import type { ExtractionResult, Extractor } from './extractor';
import { isHerAge, MAX_CHILDREN } from './extractor';
import type { Lexicon, Phrase, Span, Token } from './lexicon';
import { afterLastCorrection, containsPhrase, findPhrases, maskSpans, tokenize, withoutFillers } from './lexicon';
import { numbersAboutHer } from './attribution';
import { landAcresFrom } from './land';
import type { NumberSpan } from './numbers';
import { findNumbers } from './numbers';

const NEAR = 3;

/** Words that begin with one of the stems; a stem is one word long (D102). */
function stemSpans(tokens: readonly Token[], stems: readonly Phrase[]): Span[] {
  const starts = stems.flatMap((stem) => (stem.length === 1 && stem[0] !== undefined ? [stem[0]] : []));
  return tokens.flatMap((token, i) => (token.kind === 'word' && starts.some((start) => token.text.startsWith(start)) ? [{ start: i, end: i + 1 }] : []));
}

export function matchMaritalStatus(tokens: readonly Token[], lexicon: Lexicon): MaritalStatus[] {
  // "not married" must not also count as "married", and "husband left me" must never read as widowed,
  // so the more specific classes mask their words first (D52).
  let remaining: Token[] = [...tokens];
  const found: MaritalStatus[] = [];
  for (const status of ['separated', 'divorced', 'single', 'widowed', 'married'] as const satisfies readonly MaritalStatus[]) {
    const words = findPhrases(remaining, lexicon.maritalStatus[status]);
    const spans = status === 'widowed' ? [...words, ...stemSpans(remaining, lexicon.groups.widowStems)] : words;
    if (spans.length > 0) found.push(status);
    remaining = maskSpans(remaining, spans);
  }
  return MARITAL_STATUSES.filter((s) => found.includes(s));
}

export function matchRationCard(tokens: readonly Token[], lexicon: Lexicon): boolean[] {
  const negative = findPhrases(tokens, lexicon.rationCard.hasNot);
  const positive = findPhrases(maskSpans(tokens, negative), lexicon.rationCard.has);
  return [...(positive.length > 0 ? [true] : []), ...(negative.length > 0 ? [false] : [])];
}

function numberBefore(numbers: readonly NumberSpan[], spans: readonly Span[]): number | undefined {
  for (const span of spans) {
    const hit = numbers.find((n) => n.end === span.start);
    if (hit !== undefined) return hit.value;
  }
  return undefined;
}

function numberNear(numbers: readonly NumberSpan[], spans: readonly Span[]): number | undefined {
  for (const span of spans) {
    const after = numbers.find((n) => n.start >= span.end && n.start - span.end < NEAR);
    if (after !== undefined) return after.value;
    const before = numbers.find((n) => n.end <= span.start && span.start - n.end < NEAR);
    if (before !== undefined) return before.value;
  }
  return undefined;
}

function numberAfter(numbers: readonly NumberSpan[], spans: readonly Span[]): number | undefined {
  for (const span of spans) {
    const hit = numbers.find((n) => n.start >= span.end && n.start - span.end < NEAR);
    if (hit !== undefined) return hit.value;
  }
  return undefined;
}

function extractAge(tokens: readonly Token[], allNumbers: readonly NumberSpan[], lexicon: Lexicon): number | undefined {
  // Her husband's or son's age, or "2 years ago", is never her age (D52).
  const numbers = numbersAboutHer(tokens, allNumbers, lexicon);
  const age = numberBefore(numbers, findPhrases(tokens, lexicon.groups.ageBefore)) ?? numberAfter(numbers, findPhrases(tokens, lexicon.groups.ageAfter));
  return age !== undefined && isHerAge(age) ? age : undefined;
}

function extractChildren(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): ExtractedFacts['children'] {
  if (containsPhrase(tokens, lexicon.groups.none)) return { count: 0, ages: [] };
  // "Twins" next to other children makes a count easy to mis-hear: leave it to the direct question (D60).
  if (containsPhrase(tokens, lexicon.groups.twins)) return undefined;
  const count = numberBefore(numbers, findPhrases(tokens, lexicon.groups.children));
  // Ages are left empty on purpose: the direct question collects them (D17).
  return count !== undefined && Number.isInteger(count) && count <= MAX_CHILDREN ? { count, ages: [] } : undefined;
}

function extractIncome(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): number | undefined {
  // "200 a day" / "rojuku 200" is not a monthly figure: that number is never heard as income (D42).
  // Only a number right next to the day/week/year word is dropped, so "45 years old" still leaves "8000 rupees".
  const periods = findPhrases(tokens, lexicon.groups.notMonthly);
  const monthly = numbers.filter((n) => !periods.some((p) => (p.start >= n.end && p.start - n.end <= 2) || (p.end <= n.start && n.start - p.end <= 1)));
  const income =
    numberBefore(monthly, findPhrases(tokens, lexicon.groups.currency)) ?? numberNear(monthly, findPhrases(tokens, lexicon.groups.income));
  return income !== undefined && Number.isInteger(income) ? income : undefined;
}

function extractLand(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): number | undefined {
  if (containsPhrase(tokens, lexicon.groups.noLand)) return 0;
  // Leased land is not hers: leave it unheard and let her answer the land question (D52).
  if (containsPhrase(tokens, lexicon.groups.leasedLand)) return undefined;
  return landAcresFrom(tokens, numbers, lexicon) ?? undefined;
}

function extractOccupation(tokens: readonly Token[], lexicon: Lexicon): string | undefined {
  for (const [label, phrases] of lexicon.occupation) {
    if (containsPhrase(tokens, phrases)) return label;
  }
  return undefined;
}

function single<T>(values: readonly T[]): T | undefined {
  return values.length === 1 ? values[0] : undefined;
}

function factsFromTokens(tokens: readonly Token[], lexicon: Lexicon): ExtractedFacts {
  const numbers = findNumbers(tokens, lexicon.numbers);
  const facts: ExtractedFacts = {};
  const age = extractAge(tokens, numbers, lexicon);
  if (age !== undefined) facts.age = age;
  const maritalStatus = single(matchMaritalStatus(tokens, lexicon));
  if (maritalStatus !== undefined) facts.maritalStatus = maritalStatus;
  const children = extractChildren(tokens, numbers, lexicon);
  if (children !== undefined) facts.children = children;
  const landAcres = extractLand(tokens, numbers, lexicon);
  if (landAcres !== undefined) facts.landAcres = landAcres;
  const monthlyIncome = extractIncome(tokens, numbers, lexicon);
  if (monthlyIncome !== undefined) facts.monthlyIncome = monthlyIncome;
  const rationCard = single(matchRationCard(tokens, lexicon));
  if (rationCard !== undefined) facts.rationCard = rationCard;
  const occupation = extractOccupation(tokens, lexicon);
  if (occupation !== undefined) facts.occupation = occupation;
  return facts;
}

/** Facts from free speech. Fillers are ignored, and anything she corrects later in the sentence wins. */
export function extractFacts(text: string, lexicon: Lexicon): ExtractedFacts {
  const tokens = withoutFillers(tokenize(text), lexicon);
  const facts = factsFromTokens(tokens, lexicon);
  const tail = afterLastCorrection(tokens, lexicon);
  return tail === null ? facts : { ...facts, ...factsFromTokens(tail, lexicon) };
}

export function hasSchemeKeyword(text: string, keywords: readonly Phrase[]): boolean {
  return containsPhrase(tokenize(text), keywords);
}

export class RuleBasedExtractor implements Extractor {
  private readonly lexicon: Lexicon;

  constructor(lexicon: Lexicon) {
    this.lexicon = lexicon;
  }

  extract(text: string, hintLang: Lang): ExtractionResult {
    return {
      facts: extractFacts(text, this.lexicon),
      schemeKeywordFound: hasSchemeKeyword(text, this.lexicon.groups.schemeKeywords),
      lang: hintLang,
    };
  }
}
