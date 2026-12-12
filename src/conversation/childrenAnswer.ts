/**
 * @name childrenAnswer.ts
 * @functionality Reads the children answer: count and ages, counts by kind ("two sons and a daughter"), twins, infants in months, grandchildren refused.
 * @layer conversation (pure)
 * @see docs/conversation-flow.md §10, docs/decisions.md D17, D37, D42, D43, D52, D77
 */
import { MAX_CHILD_AGE, MAX_CHILDREN } from '../extraction/extractor';
import type { Lexicon, Span, Token } from '../extraction/lexicon';
import { containsPhrase, findPhrases } from '../extraction/lexicon';
import type { NumberSpan } from '../extraction/numbers';
import type { ParseResult } from './confirmAnswer';

/** What the call already knows about her children before this answer. */
export interface KnownChildren {
  count: number;
  /** Ages she has already given, when she answers them a few at a time. */
  ages: readonly number[];
  /** True right after Bharosa asked "how old is each one?": then a bare number is an age, never a count. */
  askedForAges: boolean;
}

const INVALID = { kind: 'invalid' } as const;
const MONTHS_REACH = 2;

const isChildAge = (age: number): boolean => Number.isInteger(age) && age >= 0 && age <= MAX_CHILD_AGE;

/** "8 months" is a baby: age 0 in years. The number is kept, its value becomes 0. */
function withInfantsAsZero(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): NumberSpan[] {
  const months = findPhrases(tokens, lexicon.groups.months);
  return numbers.map((n) => (months.some((m) => m.start >= n.end && m.start - n.end < MONTHS_REACH) ? { ...n, value: 0 } : n));
}

interface KindCount {
  total: number;
  /** Numbers used as counts ("two" in "two sons"); the rest are ages. */
  countSpans: readonly NumberSpan[];
  sources: number;
  twins: boolean;
}

/**
 * Counts children by kind: a number right before a child word is a count; a singular child word
 * ("a son", "daughter") with no number before it is one child; "twins" is two.
 */
function countByKind(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): KindCount {
  // A count before a generic word ("two children, a son and a daughter") is the total already.
  const generic = findPhrases(tokens, lexicon.factNames.children);
  if (numbers.some((n) => generic.some((g) => g.start === n.end))) return { total: 0, countSpans: [], sources: 0, twins: false };
  const childWords = findPhrases(tokens, lexicon.groups.children);
  const singular = lexicon.groups.childSingular;
  const twinSpans = findPhrases(tokens, lexicon.groups.twins);
  const countSpans: NumberSpan[] = [];
  let total = 0;
  let sources = 0;
  for (const word of childWords) {
    const count = numbers.find((n) => n.end === word.start);
    if (count !== undefined) {
      countSpans.push(count);
      total += count.value;
      sources += 1;
    } else if (isSingular(tokens, word, singular)) {
      total += 1;
      sources += 1;
    }
  }
  for (const twin of twinSpans) {
    if (!numbers.some((n) => n.end === twin.start)) {
      total += 2;
      sources += 1;
    }
  }
  return { total, countSpans, sources, twins: twinSpans.length > 0 };
}

function isSingular(tokens: readonly Token[], span: Span, singular: Lexicon['groups']['childSingular']): boolean {
  return findPhrases(tokens.slice(span.start, span.end), singular).some((s) => s.start === 0 && s.end === span.end - span.start);
}

function fromKinds(kinds: KindCount, numbers: readonly NumberSpan[]): ParseResult | null {
  // Only a real mix of kinds ("two sons and a daughter", "twins and a son") is read this way;
  // a single "two children, 10 and 7" keeps the plain count-then-ages reading below.
  if (kinds.sources < 2 && !kinds.twins) return null;
  if (kinds.total < 1 || kinds.total > MAX_CHILDREN) return INVALID;
  const ages = numbers.filter((n) => !kinds.countSpans.includes(n)).map((n) => n.value);
  if (!ages.every(isChildAge)) return INVALID;
  // "twins aged 7": one age for both.
  const [only] = ages;
  if (kinds.twins && kinds.total === 2 && ages.length === 1 && only !== undefined) return { kind: 'value', fact: 'children', value: { count: 2, ages: [only, only] } };
  if (ages.length === kinds.total) return { kind: 'value', fact: 'children', value: { count: kinds.total, ages } };
  if (ages.length < kinds.total) return { kind: 'invalid', reason: 'needAges', count: kinds.total, ages };
  return INVALID;
}

function fromKnownCount(tokens: readonly Token[], values: readonly number[], lexicon: Lexicon, known: KnownChildren): ParseResult | null {
  const [count] = values;
  const complete = count !== undefined && values.length - 1 === count && count > 0;
  // A bare count is ambiguous on its own; after the ages question (or with two or more children heard) bare numbers are the ages.
  if (known.count <= 0 || complete || values.length === 0 || !values.every(isChildAge)) return null;
  if (!(known.askedForAges || (known.count > 1 && values.length >= 2))) return null;
  // "I have two children" said again while the ages are asked is the count repeated, not an age of 2.
  const restatedCount = values.length === 1 && count === known.count && containsPhrase(tokens, lexicon.groups.children);
  if (restatedCount) return { kind: 'invalid', reason: 'needAges', count: known.count, ages: known.askedForAges ? known.ages : [] };
  const given = [...(known.askedForAges ? known.ages : []), ...values];
  if (given.length === known.count) return { kind: 'value', fact: 'children', value: { count: known.count, ages: given } };
  if (given.length < known.count) return { kind: 'invalid', reason: 'needAges', count: known.count, ages: given };
  return null;
}

/** "one is 20, one more is 25": the "one" points at a child; only 20 and 25 are numbers here (D77). */
function pointersDropped(tokens: readonly Token[], numbers: readonly NumberSpan[], lexicon: Lexicon): NumberSpan[] {
  const pointers = findPhrases(tokens, lexicon.groups.childEach);
  return numbers.filter((n) => !pointers.some((p) => n.start >= p.start && n.end <= p.end));
}

export function parseChildren(tokens: readonly Token[], rawNumbers: readonly NumberSpan[], lexicon: Lexicon, known: KnownChildren | null): ParseResult {
  // Grandchildren are not her children for these rules; she is asked to count her own (D52).
  if (containsPhrase(tokens, lexicon.groups.grandchildren)) return { kind: 'invalid', reason: 'grandchildren' };
  if (containsPhrase(tokens, lexicon.groups.none)) return { kind: 'value', fact: 'children', value: { count: 0, ages: [] } };
  const numbers = withInfantsAsZero(tokens, pointersDropped(tokens, rawNumbers, lexicon), lexicon);
  const values = numbers.map((n) => n.value);

  if (known !== null) {
    const continued = fromKnownCount(tokens, values, lexicon, known);
    if (continued !== null) return continued;
  }
  const byKind = fromKinds(countByKind(tokens, numbers, lexicon), numbers);
  if (byKind !== null) return byKind;

  // "a son aged 8": one child named in words, one number, which is the age.
  const [only] = values;
  if (values.length === 1 && only !== undefined && containsPhrase(tokens, lexicon.groups.oneChild)) {
    return isChildAge(only) ? { kind: 'value', fact: 'children', value: { count: 1, ages: [only] } } : INVALID;
  }
  if (values.length === 0 && containsPhrase(tokens, lexicon.groups.oneChild)) return { kind: 'invalid', reason: 'needAges', count: 1, ages: [] };
  const [count, ...ages] = values;
  if (count === undefined || !Number.isInteger(count) || count < 0 || count > MAX_CHILDREN) return INVALID;
  if (!ages.every(isChildAge) || ages.length > count) return INVALID;
  if (ages.length < count) return { kind: 'invalid', reason: 'needAges', count, ages };
  return { kind: 'value', fact: 'children', value: { count, ages } };
}
