/**
 * @name lexicon.ts
 * @functionality Lexicon loader and phrase matcher: tokenizer, fillers, self-correction tail, merged te/hi/en words.
 * @layer extraction (pure)
 * @see D27, D34
 */
import { z } from 'zod';
import type { Lang, MaritalStatus } from '../domain/types';

export type Token = { kind: 'word'; text: string } | { kind: 'number'; text: string; value: number } | { kind: 'break' };

/** A phrase is a sequence of word tokens matched contiguously. */
export type Phrase = readonly string[];

export interface Span {
  start: number;
  end: number;
}

const PhraseListSchema = z.array(z.string().min(1));

const LexiconFileSchema = z
  .object({
    $comment: z.string().optional(),
    lang: z.enum(['te', 'hi', 'en']),
    dontKnow: PhraseListSchema,
    yes: PhraseListSchema,
    no: PhraseListSchema,
    ack: PhraseListSchema,
    optOut: PhraseListSchema,
    /** Words that may stand next to a stop word and still close the call ("please stop now", D80). */
    stopExtras: PhraseListSchema,
    negation: PhraseListSchema,
    repeat: PhraseListSchema,
    none: PhraseListSchema,
    noLand: PhraseListSchema,
    children: PhraseListSchema,
    schemeKeywords: PhraseListSchema,
    income: PhraseListSchema,
    currency: PhraseListSchema,
    ageBefore: PhraseListSchema,
    ageAfter: PhraseListSchema,
    landUnits: PhraseListSchema,
    fillers: PhraseListSchema,
    corrections: PhraseListSchema,
    revise: PhraseListSchema,
    notMonthly: PhraseListSchema,
    noIncome: PhraseListSchema,
    oneChild: PhraseListSchema,
    proceed: PhraseListSchema,
    /** Owner-supplied go-ahead phrases that count anywhere in a read-back reply, never in another state (D97). */
    readbackGoAhead: PhraseListSchema,
    documents: PhraseListSchema,
    why: PhraseListSchema,
    relatives: PhraseListSchema,
    timeAgo: PhraseListSchema,
    twins: PhraseListSchema,
    months: PhraseListSchema,
    grandchildren: PhraseListSchema,
    childSingular: PhraseListSchema,
    /** "one is 20", "the other one": a "one" that points at a child, never a count or an age (D77). */
    childEach: PhraseListSchema,
    /** "saath (saal)": sixty only as the whole answer to the age question; elsewhere it means "with" (D85). */
    bareSixty: PhraseListSchema,
    /** Beginnings of the one word for widow: the recogniser's different spellings of it all start with one (D102). */
    widowStems: PhraseListSchema,
    /** "thousands", "lakhs": an amount only after a number; alone they are asked again (D106). */
    pluralMultipliers: PhraseListSchema,
    guntaUnits: PhraseListSchema,
    bornIn: PhraseListSchema,
    notRationCard: PhraseListSchema,
    leasedLand: PhraseListSchema,
    switchCues: PhraseListSchema,
    abilityCues: PhraseListSchema,
    factNames: z
      .object({
        age: PhraseListSchema,
        maritalStatus: PhraseListSchema,
        children: PhraseListSchema,
        landAcres: PhraseListSchema,
        monthlyIncome: PhraseListSchema,
        rationCard: PhraseListSchema,
      })
      .strict(),
    languageNames: z.object({ te: PhraseListSchema, hi: PhraseListSchema, en: PhraseListSchema }).strict(),
    maritalStatus: z
      .object({ widowed: PhraseListSchema, married: PhraseListSchema, separated: PhraseListSchema, divorced: PhraseListSchema, single: PhraseListSchema })
      .strict(),
    rationCard: z.object({ has: PhraseListSchema, hasNot: PhraseListSchema }).strict(),
    occupation: z.record(z.string().regex(/^[a-z_]+$/), PhraseListSchema),
    numbers: z
      .object({
        units: z.record(z.string(), z.number().int().min(0).max(99)),
        multipliers: z.record(z.string(), z.number().int().min(100)),
        // A number word that is also an everyday word elsewhere ("do" = two in Hindi, "do not" in English)
        // is not read as a number when followed by one of these words.
        notBefore: z.record(z.string(), z.array(z.string())).optional(),
      })
      .strict(),
  })
  .strict();

export type LexiconFile = z.infer<typeof LexiconFileSchema>;

export const PHRASE_GROUPS = [
  'dontKnow',
  'yes',
  'no',
  'ack',
  'optOut',
  'stopExtras',
  'negation',
  'repeat',
  'none',
  'noLand',
  'children',
  'schemeKeywords',
  'income',
  'currency',
  'ageBefore',
  'ageAfter',
  'landUnits',
  'fillers',
  'corrections',
  'revise',
  'notMonthly',
  'noIncome',
  'oneChild',
  'proceed',
  'readbackGoAhead',
  'documents',
  'why',
  'relatives',
  'timeAgo',
  'twins',
  'months',
  'grandchildren',
  'childSingular',
  'childEach',
  'bareSixty',
  'widowStems',
  'pluralMultipliers',
  'guntaUnits',
  'bornIn',
  'notRationCard',
  'leasedLand',
  'switchCues',
  'abilityCues',
] as const;

export type PhraseGroup = (typeof PHRASE_GROUPS)[number];

export interface NumberWords {
  units: ReadonlyMap<string, number>;
  multipliers: ReadonlyMap<string, number>;
  notBefore: ReadonlyMap<string, ReadonlySet<string>>;
}

export type RevisableFact = 'age' | 'maritalStatus' | 'children' | 'landAcres' | 'monthlyIncome' | 'rationCard';

/** All languages merged: people mix scripts in one sentence, so every utterance is matched against all of them. */
export interface Lexicon {
  langs: readonly Lang[];
  groups: { readonly [G in PhraseGroup]: readonly Phrase[] };
  maritalStatus: { readonly [M in MaritalStatus]: readonly Phrase[] };
  /** The names of each language, in any script, for an explicit switch ("in Telugu", "Hindi mein") (D58). */
  languageNames: { readonly [L in Lang]: readonly Phrase[] };
  rationCard: { has: readonly Phrase[]; hasNot: readonly Phrase[] };
  occupation: ReadonlyMap<string, readonly Phrase[]>;
  /** Words that name a fact, used when she revises an earlier answer ("change my age to 40"). */
  factNames: { readonly [F in RevisableFact]: readonly Phrase[] };
  numbers: NumberWords;
}

export class LexiconError extends Error {
  constructor(fileName: string, details: string) {
    super(`${fileName}: ${details}`);
    this.name = 'LexiconError';
  }
}

export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .toLowerCase();
}

// Hyphenated compounds ("non-stop") stay one word so their parts cannot match on their own.
const TOKEN_PATTERN = /\d+(?:\.\d+)?|[\p{L}\p{M}']+(?:-[\p{L}\p{M}']+)*|[^\s\p{L}\p{M}\d]/gu;

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  for (const match of normalizeText(text).matchAll(TOKEN_PATTERN)) {
    const raw = match[0];
    if (/^\d/.test(raw)) {
      tokens.push({ kind: 'number', text: raw, value: Number(raw) });
      continue;
    }
    const word = raw.replace(/^'+|'+$/g, '');
    tokens.push(/[\p{L}\p{M}]/u.test(word) ? { kind: 'word', text: word } : { kind: 'break' });
  }
  return tokens;
}

function toPhrase(text: string): Phrase {
  return tokenize(text).flatMap((t) => (t.kind === 'word' ? [t.text] : t.kind === 'number' ? [t.text] : []));
}

function toPhrases(list: readonly string[]): Phrase[] {
  return list.map(toPhrase).filter((p) => p.length > 0);
}

function parseFile(fileName: string, raw: unknown): LexiconFile {
  const parsed = LexiconFileSchema.safeParse(raw);
  if (!parsed.success) {
    throw new LexiconError(fileName, parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; '));
  }
  return parsed.data;
}

function addNumberWords(target: Map<string, number>, fileName: string, source: Record<string, number>): void {
  for (const [word, value] of Object.entries(source)) {
    const key = normalizeText(word);
    const existing = target.get(key);
    if (existing !== undefined && existing !== value) throw new LexiconError(fileName, `number word '${word}' has two values`);
    target.set(key, value);
  }
}

type ParsedFile = { fileName: string; data: LexiconFile };

function mergeOccupations(parsed: readonly ParsedFile[]): Map<string, Phrase[]> {
  const occupation = new Map<string, Phrase[]>();
  for (const { data } of parsed) {
    for (const [label, list] of Object.entries(data.occupation)) occupation.set(label, [...(occupation.get(label) ?? []), ...toPhrases(list)]);
  }
  return occupation;
}

function mergeNumberWords(parsed: readonly ParsedFile[]): NumberWords {
  const units = new Map<string, number>();
  const multipliers = new Map<string, number>();
  const notBefore = new Map<string, Set<string>>();
  for (const { fileName, data } of parsed) {
    addNumberWords(units, fileName, data.numbers.units);
    addNumberWords(multipliers, fileName, data.numbers.multipliers);
    for (const [word, followers] of Object.entries(data.numbers.notBefore ?? {})) {
      const key = normalizeText(word);
      notBefore.set(key, new Set([...(notBefore.get(key) ?? []), ...followers.map(normalizeText)]));
    }
  }
  return { units, multipliers, notBefore };
}

// The JSON is handed in by the caller (D26) so extraction stays free of I/O.
export function loadLexicon(files: readonly { fileName: string; raw: unknown }[]): Lexicon {
  const parsed: ParsedFile[] = files.map((f) => ({ fileName: f.fileName, data: parseFile(f.fileName, f.raw) }));
  const collect = (pick: (file: LexiconFile) => readonly string[]): Phrase[] => parsed.flatMap((f) => toPhrases(pick(f.data)));
  const groups = Object.fromEntries(PHRASE_GROUPS.map((group) => [group, collect((f) => f[group])] as const)) as { [G in PhraseGroup]: Phrase[] };
  const names = (fact: RevisableFact): Phrase[] => collect((f) => f.factNames[fact]);
  return {
    langs: parsed.map((f) => f.data.lang),
    groups,
    languageNames: { te: collect((f) => f.languageNames.te), hi: collect((f) => f.languageNames.hi), en: collect((f) => f.languageNames.en) },
    maritalStatus: {
      widowed: collect((f) => f.maritalStatus.widowed),
      married: collect((f) => f.maritalStatus.married),
      separated: collect((f) => f.maritalStatus.separated),
      divorced: collect((f) => f.maritalStatus.divorced),
      single: collect((f) => f.maritalStatus.single),
    },
    rationCard: { has: collect((f) => f.rationCard.has), hasNot: collect((f) => f.rationCard.hasNot) },
    occupation: mergeOccupations(parsed),
    factNames: {
      age: names('age'),
      maritalStatus: names('maritalStatus'),
      children: names('children'),
      landAcres: names('landAcres'),
      monthlyIncome: names('monthlyIncome'),
      rationCard: names('rationCard'),
    },
    numbers: mergeNumberWords(parsed),
  };
}

function tokenText(token: Token | undefined): string | null {
  if (token === undefined || token.kind === 'break') return null;
  return token.text;
}

function matchesAt(tokens: readonly Token[], phrase: Phrase, start: number): boolean {
  return phrase.every((word, i) => tokenText(tokens[start + i]) === word);
}

/** All non-overlapping matches, longest phrase first at each position. */
export function findPhrases(tokens: readonly Token[], phrases: readonly Phrase[]): Span[] {
  const sorted = [...phrases].sort((a, b) => b.length - a.length);
  const spans: Span[] = [];
  let i = 0;
  while (i < tokens.length) {
    const hit = sorted.find((p) => matchesAt(tokens, p, i));
    if (hit === undefined) {
      i += 1;
    } else {
      spans.push({ start: i, end: i + hit.length });
      i += hit.length;
    }
  }
  return spans;
}

export function containsPhrase(tokens: readonly Token[], phrases: readonly Phrase[]): boolean {
  return findPhrases(tokens, phrases).length > 0;
}

/** Replaces matched tokens with breaks so a negative phrase cannot also count as a positive one. */
export function maskSpans(tokens: readonly Token[], spans: readonly Span[]): Token[] {
  const masked = [...tokens];
  for (const span of spans) {
    for (let i = span.start; i < span.end; i += 1) masked[i] = { kind: 'break' };
  }
  return masked;
}

/** True when the utterance is made only of the given phrases (e.g. a bare "yes ok"). */
export function coveredBy(tokens: readonly Token[], phrases: readonly Phrase[]): boolean {
  const content = tokens.filter((t) => t.kind !== 'break');
  if (content.length === 0) return false;
  const covered = findPhrases(content, phrases).reduce((sum, s) => sum + (s.end - s.start), 0);
  return covered === content.length;
}

/** Drops filler sounds ("umm", "uh") so they cannot split a number or hide a bare "yes". */
export function withoutFillers(tokens: readonly Token[], lexicon: Lexicon): Token[] {
  const fillers = new Set(lexicon.groups.fillers.filter((p) => p.length === 1).map((p) => p[0]));
  return tokens.filter((t) => t.kind !== 'word' || !fillers.has(t.text));
}

/**
 * The words after her last self-correction ("35, actually 40" gives "40"), or null when she made none.
 * Callers try this tail first and fall back to the whole answer, so a correction word that is really
 * part of the answer ("I am not married") does no harm.
 */
export function afterLastCorrection(tokens: readonly Token[], lexicon: Lexicon): Token[] | null {
  const spans = findPhrases(tokens, lexicon.groups.corrections);
  const last = spans[spans.length - 1];
  if (last === undefined) return null;
  const tail = tokens.slice(last.end);
  return tail.some((t) => t.kind !== 'break') ? tail : null;
}

export function contentTokens(tokens: readonly Token[]): Token[] {
  return tokens.filter((t) => t.kind !== 'break');
}
